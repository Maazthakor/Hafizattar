import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bell,
  BarChart3,
  Bot,
  Camera,
  Copy,
  Download,
  FolderTree,
  History,
  LogOut,
  MessageSquare,
  Package,
  PanelsTopLeft,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  Users,
  Warehouse,
} from 'lucide-react';
import { authFetch, getAdminSession, loginAdmin, logOut } from '../lib/session';
import { formatINR } from '../lib/imageUtils';
import { PRODUCT_PLACEHOLDER } from '../lib/placeholder';
import { calculateInclusiveGst } from '../lib/storeLogic';
import { attentionItems, type AttentionKey } from '../lib/attention';
import { DUPLICATE_WINDOW_MINUTES, findPossibleDuplicateOrderIds } from '../lib/duplicateOrders';
import {
  countOrdersByStatus,
  filterOrders,
  isOrderStatusFilter,
  ORDER_STATUSES,
  type OrderStatusFilter,
} from '../lib/orderSearch';
import { parseCsv, toCsvCell } from '../lib/csv';
import type {
  AbandonedCartDTO,
  AdminUserDTO,
  CategoryDTO,
  CommunityPostDTO,
  ConciergeFaqDTO,
  OrderDTO,
  ProductDTO,
  ReviewDTO,
  ShopSettingsDTO,
} from '../types/store';
import { QuickPhotoUploader } from './QuickPhotoUploader';
import { WebsiteEditor } from './WebsiteEditor';
import { ActivityPanel } from './admin/ActivityPanel';
import { CouponsPanel } from './admin/CouponsPanel';
import { CustomersPanel } from './admin/CustomersPanel';
import { InsightsPanel } from './admin/InsightsPanel';
import { RequestsPanel } from './admin/RequestsPanel';

/** The admin place where each kind of "needs attention" item is dealt with. */
const ATTENTION_TAB: Record<AttentionKey, AdminTab> = {
  pendingOrders: 'orders',
  possibleDuplicates: 'orders',
  newEnquiries: 'requests',
  readyBackInStock: 'requests',
  lowStock: 'inventory',
};

interface ShopkeeperDashboardProps {
  onBackToStore: () => void;
  onCatalogMutated: () => void;
}

type AdminTab =
  | 'overview'
  | 'upload'
  | 'products'
  | 'categories'
  | 'orders'
  | 'inventory'
  | 'community'
  | 'faqs'
  | 'reports'
  | 'website'
  | 'coupons'
  | 'insights'
  | 'customers'
  | 'requests'
  | 'activity'
  | 'settings';

/** What the Settings tab saves. Everything customers read on the site is in the Website Editor. */
const SETTINGS_TAB_FIELDS = [
  'shopName',
  'tagline',
  'supportEmail',
  'whatsappNumber',
  'phoneDisplay',
  'businessHours',
  'address',
  'upiId',
  'upiQrImageUrl',
  'freeDeliveryThreshold',
  'standardDeliveryCharge',
  'storeState',
  'sameStateDeliveryDays',
  'otherStateDeliveryDays',
  'razorpayEnabled',
  'codEnabled',
] as const;

export function ShopkeeperDashboard({
  onBackToStore,
  onCatalogMutated,
}: ShopkeeperDashboardProps) {
  const [sessionUser, setSessionUser] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  const [currentAdmin, setCurrentAdmin] = useState<AdminUserDTO | null>(null);
  const [settings, setSettings] = useState<ShopSettingsDTO | null>(null);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [reviews, setReviews] = useState<ReviewDTO[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPostDTO[]>([]);
  // Open customer requests, counted for the overview. Null until they have loaded (or if they could not be checked).
  const [requestCounts, setRequestCounts] = useState<{ newEnquiries: number; readyBackInStock: number } | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUserDTO[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartDTO[]>([]);
  const [faqs, setFaqs] = useState<ConciergeFaqDTO[]>([]);
  const [editingFaqId, setEditingFaqId] = useState<number | null>(null);
  const [faqKeywords, setFaqKeywords] = useState('');
  const [faqAnswerEn, setFaqAnswerEn] = useState('');
  const [faqAnswerHi, setFaqAnswerHi] = useState('');
  const [faqAnswerGu, setFaqAnswerGu] = useState('');
  const [faqActive, setFaqActive] = useState(true);

  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatusFilter>('all');
  const [invoiceOrder, setInvoiceOrder] = useState<OrderDTO | null>(null);
  const [invoiceGstRate, setInvoiceGstRate] = useState<5 | 18>(18);
  const [multilingualModal, setMultilingualModal] = useState<{
    productName: string;
    english: string;
    hindi: string;
    gujarati: string;
  } | null>(null);
  const [loadingAiId, setLoadingAiId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  // CSV Bulk Import state
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,category,fragranceFamily,intensity,price6ml,stock,description\nAssam Wild Oud,Oud,Oud,Intense,2200,15,Single-origin smoky Assamese agarwood oil.',
  );

  // Quick forms
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCategory, setEditingCategory] = useState<CategoryDTO | null>(null);
  const [editingPost, setEditingPost] = useState<CommunityPostDTO | null>(null);

  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceBody, setAnnounceBody] = useState('');
  const [announceType, setAnnounceType] = useState<'announcement' | 'offer'>('announcement');

  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'shopkeeper' | 'super_admin'>('shopkeeper');

  const [settingsForm, setSettingsForm] = useState<ShopSettingsDTO | null>(null);
  const [toast, setToast] = useState('');
  const websiteDirtyRef = useRef(false);
  const confirmLeave = () =>
    !websiteDirtyRef.current ||
    window.confirm('You have website changes that are not saved. Leave without saving them?');
  const leaveToStore = () => {
    if (confirmLeave()) onBackToStore();
  };
  const signOut = async () => {
    if (!confirmLeave()) return;
    await logOut();
    setSessionUser(null);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    let cancelled = false;
    getAdminSession()
      .then((status) => {
        if (cancelled) return;
        setAuthConfigured(status.configured);
        setSessionUser(status.authenticated ? (status.username ?? 'admin') : null);
      })
      .catch(() => {
        if (!cancelled) setSessionUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoginSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loginBusy || !authConfigured) return;
    setLoginBusy(true);
    setLoginError('');
    try {
      const result = await loginAdmin(loginUsername, loginPassword);
      setLoginPassword('');
      setSessionUser(result.username);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setLoginBusy(false);
    }
  };

  const loadDashboard = async () => {
    if (!sessionUser) return;
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/admin/dashboard');
      if (res.status === 401) {
        setSessionUser(null);
        throw new Error('Your admin sign-in has ended. Please sign in again.');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load dashboard.');
      setCurrentAdmin(data.currentAdmin);
      setSettings(data.settings);
      setSettingsForm(data.settings);
      setCategories(data.categories);
      setProducts(data.products);
      setOrders(data.orders);
      setReviews(data.reviews);
      setCommunityPosts(data.communityPosts);
      setAdminUsers(data.adminUsers);
      setAbandonedCarts(data.abandonedCarts || []);
      setFaqs(data.faqs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && sessionUser) {
      loadDashboard();
    }
  }, [authReady, sessionUser]);

  // The overview counts open customer requests. They are fetched when the overview is shown, so they stay fresh
  // after the owner has worked through the Customer Requests tab.
  useEffect(() => {
    if (!authReady || !sessionUser || activeTab !== 'overview') return;
    let cancelled = false;
    const loadRequestCounts = async () => {
      try {
        const [enquiriesRes, alertsRes] = await Promise.all([
          authFetch('/api/admin/enquiries'),
          authFetch('/api/admin/stock-alerts'),
        ]);
        if (!enquiriesRes.ok || !alertsRes.ok) return;
        const enquiriesData = await enquiriesRes.json();
        const alertsData = await alertsRes.json();
        const enquiries: Array<{ status: string }> = Array.isArray(enquiriesData.enquiries)
          ? enquiriesData.enquiries
          : [];
        const alerts: Array<{ status: string; inStockNow: boolean }> = Array.isArray(alertsData.alerts)
          ? alertsData.alerts
          : [];
        if (cancelled) return;
        setRequestCounts({
          newEnquiries: enquiries.filter((enquiry) => enquiry.status === 'new').length,
          readyBackInStock: alerts.filter((alert) => alert.status === 'waiting' && alert.inStockNow).length,
        });
      } catch {
        // The overview still works without these counts. It says so under the list.
      }
    };
    void loadRequestCounts();
    return () => {
      cancelled = true;
    };
  }, [authReady, sessionUser, activeTab]);

  const handleOrderStatus = async (
    orderId: number,
    orderStatus?: OrderDTO['orderStatus'],
    paymentStatus?: OrderDTO['paymentStatus'],
  ) => {
    try {
      const res = await authFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ orderStatus, paymentStatus }),
      });
      if (!res.ok) throw new Error('Update failed');
      await loadDashboard();
      showToast('Order updated.');
    } catch {
      showToast('Could not update order.');
    }
  };

  const handleShipping = async (orderId: number, courierName: string, trackingNumber: string) => {
    try {
      const res = await authFetch(`/api/admin/orders/${orderId}/shipping`, {
        method: 'PATCH',
        body: JSON.stringify({ courierName, trackingNumber }),
      });
      if (!res.ok) throw new Error('Save failed');
      await loadDashboard();
      showToast('Shipping details saved.');
    } catch {
      showToast('Could not save shipping details.');
    }
  };

  const handleInternalNote = async (orderId: number, internalNote: string) => {
    try {
      const res = await authFetch(`/api/admin/orders/${orderId}/internal-note`, {
        method: 'PATCH',
        body: JSON.stringify({ internalNote }),
      });
      if (!res.ok) throw new Error('Save failed');
      await loadDashboard();
      showToast('Private note saved.');
    } catch {
      showToast('Could not save the note.');
    }
  };

  const getWhatsAppCustomerHref = (ord: OrderDTO) => {
    const cleanPhone = ord.customerPhone.replace(/\D/g, '');
    const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const trackUrl = `${window.location.origin}/?track=${encodeURIComponent(ord.orderCode)}`;
    const statusLine: Record<OrderDTO['orderStatus'], string> = {
      Pending: 'has been received and is awaiting confirmation.',
      Confirmed: 'is *Confirmed* and queued for hand-packing.',
      Processing: 'is currently being packed with protective cushioning.',
      Shipped: 'has been *Shipped* and is on its way to you.',
      Delivered: 'has been *Delivered*. We hope you enjoy the fragrance!',
      Cancelled: 'has been *Cancelled*. Please reply if you need assistance.',
    };
    const msg = encodeURIComponent(
      `Assalamu Alaikum ${ord.customerName},\nUpdate from *${settings?.shopName ?? 'Al-Hafiz Perfume'}*: your order *${ord.orderCode}* (${formatINR(ord.totalAmount)}) ${statusLine[ord.orderStatus]}${ord.trackingNumber ? `\nCourier: ${ord.courierName || 'Courier'}\nTracking number: ${ord.trackingNumber}` : ''}\n\nTrack your order anytime:\n${trackUrl}`,
    );
    return `https://wa.me/${fullPhone}?text=${msg}`;
  };

  const handleGenerateMultilingual = async (p: ProductDTO) => {
    setLoadingAiId(`copy-${p.id}`);
    try {
      const res = await authFetch('/api/ai/translate-description', {
        method: 'POST',
        body: JSON.stringify({
          name: p.name,
          description: p.description,
          notes: `${p.topNotes}, ${p.middleNotes}, ${p.baseNotes}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate copy.');
      setMultilingualModal({
        productName: p.name,
        english: data.copy.english,
        hindi: data.copy.hindi,
        gujarati: data.copy.gujarati,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI copy generation failed.');
    } finally {
      setLoadingAiId(null);
    }
  };

  const handleDuplicateProduct = async (id: number) => {
    const res = await authFetch(`/api/admin/products/${id}/duplicate`, { method: 'POST' });
    if (res.ok) {
      await loadDashboard();
      onCatalogMutated();
      showToast('Product duplicated.');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    const res = await authFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadDashboard();
      onCatalogMutated();
      showToast('Product deleted.');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Could not delete the product.');
    }
  };

  const handleBulkCsvImport = async () => {
    // A real CSV reader: a description with commas or quotes stays in its own column.
    const table = parseCsv(csvText);
    if (table.length < 2) {
      showToast('Paste a header row and at least one product row first.');
      return;
    }
    const headers = table[0].map((h) => h.trim());
    const rows = table.slice(1).map((cols) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = (cols[idx] ?? '').trim();
      });
      return obj;
    });
    const res = await authFetch('/api/admin/products/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || 'Could not import the CSV.');
      return;
    }
    setShowCsvModal(false);
    await loadDashboard();
    onCatalogMutated();
    const skipped: Array<{ row: number; reason: string }> = Array.isArray(data.skipped) ? data.skipped : [];
    const skipNote = skipped.length
      ? ` ${skipped.length} row(s) skipped. First: line ${skipped[0].row}, ${skipped[0].reason}`
      : '';
    showToast(`Imported ${data.importedCount ?? 0} product(s).${skipNote}`);
  };

  const handleExportSalesCsv = () => {
    const header = 'OrderCode,Customer,Phone,City,TotalINR,PaymentMethod,PaymentStatus,OrderStatus,Date\n';
    const body = orders
      .map((o) =>
        [o.orderCode, o.customerName, o.customerPhone, o.city, o.totalAmount, o.paymentMethod, o.paymentStatus, o.orderStatus, o.createdAt]
          .map(toCsvCell)
          .join(','),
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-hafiz-perfume-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-sm text-[#141715]/60">
        Loading shopkeeper studio...
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className="bg-[#FFFFFF] border border-[#141715]/12 rounded-2xl max-w-md w-full p-8 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#0B3B2B] text-[#D4AF63] flex items-center justify-center mx-auto font-display text-2xl font-bold">
            {(settings?.shopName || 'Al-Hafiz Perfume').charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold text-[#141715]">
              Shopkeeper Studio
            </h1>
            <p className="text-sm text-[#141715]/65 mt-2 leading-relaxed">
              Sign in to edit header, footer, products, stock, and orders.
            </p>
          </div>
          {!authConfigured ? (
            <p className="text-sm text-[#991B1B] leading-relaxed">
              Admin sign-in is not set up yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in your environment settings.
            </p>
          ) : null}
          <form className="space-y-3 text-left" onSubmit={handleLoginSubmit}>
            <label className="block text-xs font-semibold text-[#141715]/70">
              Username
              <input
                type="text"
                autoComplete="username"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                disabled={!authConfigured || loginBusy}
                required
                className="mt-1 w-full px-3 py-2.5 text-sm font-normal text-[#141715] bg-[#FFFFFF] border border-[#141715]/20 rounded-xl focus:outline-none focus:border-[#0B3B2B]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#141715]/70">
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                disabled={!authConfigured || loginBusy}
                required
                className="mt-1 w-full px-3 py-2.5 text-sm font-normal text-[#141715] bg-[#FFFFFF] border border-[#141715]/20 rounded-xl focus:outline-none focus:border-[#0B3B2B]"
              />
            </label>
            {loginError ? (
              <p role="alert" className="text-sm text-[#991B1B] leading-relaxed">
                {loginError}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={!authConfigured || loginBusy}
              className="w-full py-3 px-4 text-sm font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loginBusy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <button
            type="button"
            onClick={onBackToStore}
            className="text-xs font-medium text-[#141715]/65 hover:text-[#141715] underline cursor-pointer"
          >
            ← Return to Customer Storefront
          </button>
        </div>
      </div>
    );
  }


  const totalRevenue = orders
    .filter((o) => o.orderStatus !== 'Cancelled')
    .reduce((acc, o) => acc + o.totalAmount, 0);
  const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'Pending').length;
  const lowStockVariants = products.flatMap((p) =>
    p.variants
      .filter((v) => v.stockQuantity <= 5)
      .map((v) => ({ productName: p.name, ...v })),
  );

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'website', label: 'Website Editor', icon: <PanelsTopLeft className="w-4 h-4" /> },
    { id: 'upload', label: 'Photo Upload', icon: <Camera className="w-4 h-4" /> },
    { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" /> },
    { id: 'orders', label: `Orders (${pendingOrdersCount})`, icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventory', icon: <Warehouse className="w-4 h-4" /> },
    { id: 'community', label: 'Community', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'coupons', label: 'Discount Codes', icon: <Ticket className="w-4 h-4" /> },
    { id: 'insights', label: 'Shop Insights', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'requests', label: 'Customer Requests', icon: <Bell className="w-4 h-4" /> },
    { id: 'activity', label: 'Activity Log', icon: <History className="w-4 h-4" /> },
    { id: 'faqs', label: 'Bot FAQs', icon: <Bot className="w-4 h-4" /> },
    { id: 'reports', label: 'Sales Reports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const visibleOrders = filterOrders(orders, orderSearch, orderStatusFilter);
  const orderStatusCounts = countOrdersByStatus(orders);
  const possibleDuplicateIds = findPossibleDuplicateOrderIds(orders);
  const attention = attentionItems({
    pendingOrders: pendingOrdersCount,
    possibleDuplicates: possibleDuplicateIds.size,
    newEnquiries: requestCounts?.newEnquiries,
    readyBackInStock: requestCounts?.readyBackInStock,
    lowStock: lowStockVariants.length,
  });

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(productSearch.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-[#F9F6F0] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0B0E0D] text-[#F9F6F0] p-5 shrink-0 no-print">
        <div className="pb-5 border-b border-white/10">
          <div className="font-display text-2xl font-semibold text-[#D4AF63]">
            {settings?.shopName ?? 'Al-Hafiz Perfume'}
          </div>
          <div className="text-xs text-[#F9F6F0]/60 mt-1 truncate">{sessionUser}</div>
        </div>

        <nav className="mt-5 space-y-1 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setActiveTab(item.id);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#0B3B2B] text-[#FFFFFF]'
                  : 'text-[#F9F6F0]/70 hover:text-[#FFFFFF] hover:bg-white/5'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="pt-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={leaveToStore}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#F9F6F0]/80 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Live Store</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#F9F6F0]/65 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Nav Bar for Shopkeeper */}
      <div className="lg:hidden bg-[#0B0E0D] text-[#F9F6F0] px-4 py-3 space-y-3 no-print">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-semibold text-[#D4AF63]">
            Shopkeeper Studio
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={leaveToStore}
              className="px-3 py-1.5 text-xs bg-white/10 rounded-lg"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={signOut}
              className="p-1.5 text-[#F9F6F0]/70"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                activeTab === item.id ? 'bg-[#0B3B2B] text-white' : 'bg-white/10 text-white/75'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
        {toast && (
          <div
            role="status"
            className={`fixed right-5 z-50 bg-[#0B3B2B] text-[#F9F6F0] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg max-w-[calc(100vw-2.5rem)] ${
              activeTab === 'website' ? 'bottom-24' : 'bottom-5'
            }`}
          >
            {toast}
          </div>
        )}

        {error && (
          <div className="mb-6 bg-[#FEE2E2] text-[#991B1B] px-4 py-3 rounded-xl text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={signOut}
              className="underline font-semibold cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        )}

        {loading && !settings ? (
          <div className="py-20 text-center text-sm text-[#141715]/60">
            Loading shopkeeper records...
          </div>
        ) : activeTab === 'overview' ? (
          <div className="space-y-8 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#141715]">
                  Store Overview
                </h1>
                <p className="text-xs text-[#141715]/65">
                  Signed in as {currentAdmin?.displayName} ({currentAdmin?.role})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setActiveTab('upload');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Add Attar with Photo</span>
              </button>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
                <div className="text-xs text-[#141715]/55">Total Revenue</div>
                <div className="font-display text-3xl font-semibold text-[#141715] mt-1">
                  {formatINR(totalRevenue)}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
                <div className="text-xs text-[#141715]/55">Pending Orders</div>
                <div className="font-display text-3xl font-semibold text-[#0B3B2B] mt-1">
                  {pendingOrdersCount}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
                <div className="text-xs text-[#141715]/55">Active Attars</div>
                <div className="font-display text-3xl font-semibold text-[#141715] mt-1">
                  {products.length}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5">
                <div className="text-xs text-[#141715]/55">Low Stock Alerts</div>
                <div className="font-display text-3xl font-semibold text-[#B68D40] mt-1">
                  {lowStockVariants.length}
                </div>
              </div>
            </div>

            {/* Needs your attention: what to deal with today. Each button opens the place to do it. */}
            <section
              aria-labelledby="needs-attention-title"
              className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5"
            >
              <h2 id="needs-attention-title" className="font-display text-xl font-semibold text-[#141715]">
                Needs your attention
              </h2>
              {attention.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {attention.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(ATTENTION_TAB[item.key])}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#141715]/10 bg-[#F9F6F0] px-3 py-2 text-xs font-semibold text-[#141715] hover:border-[#0B3B2B] cursor-pointer"
                      >
                        <span>{item.text}</span>
                        <span aria-hidden="true" className="text-[#0B3B2B]">
                          →
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-[#141715]/65">Nothing needs attention right now.</p>
              )}
              {requestCounts === null && (
                <p className="mt-3 text-xs text-[#141715]/55">
                  Customer requests are still loading or could not be checked. Open Customer Requests to see them.
                </p>
              )}
            </section>

            {/* Recent Orders */}
            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#141715]/10 flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold text-[#141715]">
                  Latest Customer Orders
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-semibold text-[#0B3B2B] hover:underline cursor-pointer"
                >
                  View All Orders →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F9F6F0] text-[#141715]/60 border-b border-[#141715]/10">
                    <tr>
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">City</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141715]/8 tabular-nums">
                    {orders.slice(0, 6).map((ord) => (
                      <tr key={ord.id} className="hover:bg-[#F9F6F0]/60">
                        <td className="py-3 px-4 font-mono font-semibold">{ord.orderCode}</td>
                        <td className="py-3 px-4">{ord.customerName}</td>
                        <td className="py-3 px-4">{ord.city}</td>
                        <td className="py-3 px-4 text-right font-semibold">
                          {formatINR(ord.totalAmount)}
                        </td>
                        <td className="py-3 px-4">{ord.orderStatus}</td>
                        <td className="py-3 px-4 text-right">
                          {ord.orderStatus === 'Pending' ? (
                            <button
                              type="button"
                              onClick={() => handleOrderStatus(ord.id, 'Confirmed')}
                              className="px-2.5 py-1 bg-[#0B3B2B] text-white rounded text-[11px] font-semibold cursor-pointer"
                            >
                              Accept
                            </button>
                          ) : (
                            <a
                              href={getWhatsAppCustomerHref(ord)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0B3B2B] font-semibold hover:underline"
                            >
                              WhatsApp
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeTab === 'upload' ? (
          <QuickPhotoUploader
            categories={categories}
            editingProduct={editingProduct}
            onCancelEdit={() => {
              setEditingProduct(null);
              setActiveTab('products');
            }}
            onSaved={async () => {
              setEditingProduct(null);
              await loadDashboard();
              onCatalogMutated();
            }}
          />
        ) : activeTab === 'products' ? (
          <div className="space-y-5 max-w-6xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-3xl font-semibold text-[#141715]">
                Attar Catalog ({products.length})
              </h1>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products..."
                  className="px-3.5 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#FFFFFF]"
                />
                <button
                  type="button"
                  onClick={() => setShowCsvModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFFFFF] border border-[#141715]/15 rounded-lg hover:border-[#0B3B2B] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk CSV Import</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setActiveTab('upload');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Product</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 flex gap-3.5 items-start"
                >
                  <img
                    src={p.images[0]?.url || PRODUCT_PLACEHOLDER}
                    alt={p.name}
                    className="w-20 h-20 rounded-lg object-cover bg-[#F1ECE1] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-[#141715]/55">
                      {p.categoryName} · {p.variants.length} sizes
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#141715] truncate">
                      {p.name}
                    </h3>
                    <div className="text-xs font-semibold text-[#0B3B2B] tabular-nums mt-0.5">
                      From {p.variants[0] ? formatINR(p.variants[0].price) : '—'}
                    </div>

                    <div className="flex flex-wrap gap-2 mt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(p);
                          setActiveTab('upload');
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#F9F6F0] border border-[#141715]/15 rounded hover:border-[#0B3B2B] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateProduct(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#F9F6F0] border border-[#141715]/15 rounded hover:border-[#0B3B2B] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingAiId === `copy-${p.id}`}
                        onClick={() => void handleGenerateMultilingual(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#F9F6F0] border border-[#D4AF63]/60 text-[#8E6923] rounded hover:bg-[#F1ECE1] cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{loadingAiId === `copy-${p.id}` ? 'Writing...' : 'EN/HI/GU'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="px-2 py-1 text-[11px] text-[#991B1B] hover:bg-[#FEE2E2] rounded cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'orders' ? (
          <div className="space-y-5 max-w-6xl">
            <h1 className="font-display text-3xl font-semibold text-[#141715]">
              Orders & Fulfillment ({orders.length})
            </h1>

            {/* Abandoned Carts Recovery Panel */}
            {abandonedCarts.filter((c) => c.status === 'open').length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#D4AF63]/50 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#141715]">
                      Abandoned Carts — WhatsApp Recovery ({abandonedCarts.filter((c) => c.status === 'open').length})
                    </h2>
                    <p className="text-xs text-[#141715]/60">
                      Shoppers who entered their mobile number at checkout without finishing the order.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-[#141715]/8">
                  {abandonedCarts
                    .filter((c) => c.status === 'open')
                    .slice(0, 6)
                    .map((cart) => {
                      const cleanPhone = cart.customerPhone.replace(/\D/g, '');
                      const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
                      const recoveryHref = `https://wa.me/${fullPhone}?text=${encodeURIComponent(
                        `Assalamu Alaikum ${cart.customerName || 'there'}, you left ${cart.itemsSummary} (${formatINR(cart.subtotal)}) in your bag at ${settings?.shopName ?? 'Al-Hafiz Perfume'}. Would you like help completing your order? ${window.location.origin}`,
                      )}`;
                      return (
                        <div
                          key={cart.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#141715]">
                              {cart.customerName || 'Guest Shopper'} · {cart.customerPhone}{' '}
                              <span className="text-[#0B3B2B] tabular-nums">({formatINR(cart.subtotal)})</span>
                            </div>
                            <div className="text-[#141715]/65 truncate max-w-lg">{cart.itemsSummary}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={recoveryHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-[#0B3B2B] text-white font-semibold hover:bg-[#092A20]"
                            >
                              Send WhatsApp Reminder
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                await authFetch(`/api/admin/abandoned-carts/${cart.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'dismissed' }),
                                });
                                await loadDashboard();
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-[#141715]/15 text-[#141715]/65 cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#141715]/45 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search orders"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search by order code, name, phone, city or tracking no."
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:ring-2 focus:ring-[#0B3B2B]/40"
                  />
                </div>
                <select
                  aria-label="Filter orders by status"
                  value={orderStatusFilter}
                  onChange={(e) =>
                    setOrderStatusFilter(isOrderStatusFilter(e.target.value) ? e.target.value : 'all')
                  }
                  className="px-3 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] cursor-pointer"
                >
                  <option value="all">All statuses ({orders.length})</option>
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status} ({orderStatusCounts[status]})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#141715]/65">
                <span>
                  Showing {visibleOrders.length} of {orders.length} orders
                </span>
                {(orderSearch.trim() !== '' || orderStatusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSearch('');
                      setOrderStatusFilter('all');
                    }}
                    className="font-semibold text-[#0B3B2B] hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {orders.length > 0 && visibleOrders.length === 0 && (
              <p className="text-sm text-[#141715]/65 text-center py-8">
                No orders match these filters. Try a shorter search, or choose All statuses.
              </p>
            )}

            <div className="space-y-4">
              {visibleOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#141715]/10 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#141715]">
                          {ord.orderCode}
                        </span>
                        <span className="text-xs text-[#141715]/55">
                          · {new Date(ord.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-[#141715] mt-1">
                        {ord.customerName} · {ord.customerPhone}
                      </div>
                      <div className="text-xs text-[#141715]/70">
                        {ord.deliveryAddress}, {ord.city}, {ord.state} {ord.pincode}
                      </div>
                      {ord.orderNotes && (
                        <div className="text-xs text-[#0B3B2B] mt-1">
                          Note: {ord.orderNotes}
                        </div>
                      )}
                    </div>

                    <div className="text-right tabular-nums">
                      <div className="text-lg font-bold text-[#141715]">
                        {formatINR(ord.totalAmount)}
                      </div>
                      <div className="text-xs text-[#141715]/60">
                        {ord.paymentMethod} · Payment: {ord.paymentStatus}
                        {ord.upiReference ? ` (UTR: ${ord.upiReference})` : ''}
                      </div>
                      {ord.paymentMethod === 'UPI' && ord.paymentStatus !== 'paid' && ord.orderStatus !== 'Cancelled' && (
                        <div className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-[#FEF3C7] text-[#92400E]">
                          Awaiting WhatsApp Screenshot
                        </div>
                      )}
                      {ord.paymentStatus === 'paid' && ord.orderStatus === 'Cancelled' && (
                        <div className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-[#FEE2E2] text-[#991B1B]">
                          Paid but cancelled: refund or reopen
                        </div>
                      )}
                      {possibleDuplicateIds.has(ord.id) && (
                        <div className="inline-block mt-1 ml-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-[#FEF3C7] text-[#92400E]">
                          Possible duplicate: same phone and amount within {DUPLICATE_WINDOW_MINUTES} minutes. Check before dispatch.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-xs space-y-1 tabular-nums">
                    {ord.items.map((item) => (
                      <div key={item.id} className="flex justify-between text-[#141715]/80">
                        <span>
                          {item.productName} ({item.sizeLabel}) × {item.quantity}
                        </span>
                        <span>{formatINR(item.lineTotal)}</span>
                      </div>
                    ))}
                  </div>

                  <form
                    className="flex flex-wrap items-end gap-2 text-xs"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      void handleShipping(
                        ord.id,
                        String(data.get('courierName') ?? ''),
                        String(data.get('trackingNumber') ?? ''),
                      );
                    }}
                  >
                    <label className="flex flex-col gap-1">
                      <span className="text-[#141715]/60">Courier</span>
                      <input
                        name="courierName"
                        defaultValue={ord.courierName}
                        maxLength={60}
                        placeholder="Courier name"
                        className="px-2.5 py-1.5 w-44 rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[#141715]/60">Tracking number</span>
                      <input
                        name="trackingNumber"
                        defaultValue={ord.trackingNumber}
                        maxLength={60}
                        placeholder="Shown to the customer"
                        className="px-2.5 py-1.5 w-56 rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                      />
                    </label>
                    <button
                      type="submit"
                      className="px-3 py-1.5 font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
                    >
                      Save shipping
                    </button>
                  </form>

                  <form
                    className="flex flex-wrap items-end gap-2 text-xs"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      void handleInternalNote(ord.id, String(data.get('internalNote') ?? ''));
                    }}
                  >
                    <label className="flex flex-1 min-w-[240px] flex-col gap-1">
                      <span className="text-[#141715]/60">Private note (only you see this)</span>
                      <textarea
                        name="internalNote"
                        defaultValue={ord.internalNote}
                        maxLength={1000}
                        rows={2}
                        placeholder="For example: call before dispatch, gift wrap requested"
                        className="px-2.5 py-1.5 rounded-lg border border-[#141715]/15 bg-[#FFF8E7]"
                      />
                    </label>
                    <button
                      type="submit"
                      className="px-3 py-1.5 font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
                    >
                      Save note
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#141715]/8">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs text-[#141715]/60">Order:</label>
                      <select
                        value={ord.orderStatus}
                        onChange={(e) =>
                          handleOrderStatus(
                            ord.id,
                            e.target.value as OrderDTO['orderStatus'],
                          )
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] font-semibold"
                      >
                        {['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map(
                          (st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ),
                        )}
                      </select>

                      <label className="text-xs text-[#141715]/60 ml-2">Payment:</label>
                      <select
                        value={ord.paymentStatus}
                        onChange={(e) =>
                          handleOrderStatus(
                            ord.id,
                            undefined,
                            e.target.value as OrderDTO['paymentStatus'],
                          )
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] font-semibold"
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="refunded">Refunded</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {ord.paymentMethod === 'UPI' && ord.paymentStatus !== 'paid' && ord.orderStatus !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'Confirmed', 'paid')}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-lg cursor-pointer"
                        >
                          Verify Screenshot & Mark Paid
                        </button>
                      )}
                      <a
                        href={getWhatsAppCustomerHref(ord)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg"
                      >
                        WhatsApp Customer
                      </a>
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(ord)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#F9F6F0] border border-[#141715]/15 rounded-lg cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Invoice</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'categories' ? (
          <div className="space-y-6 max-w-4xl">
            <h1 className="font-display text-3xl font-semibold text-[#141715]">Categories</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                await authFetch('/api/admin/categories', {
                  method: 'POST',
                  body: JSON.stringify({ name: newCatName.trim(), description: newCatDesc.trim() }),
                });
                setNewCatName('');
                setNewCatDesc('');
                await loadDashboard();
                onCatalogMutated();
                showToast('Category added.');
              }}
              className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 flex flex-wrap gap-3"
            >
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category name (e.g. Sandalwood)"
                className="flex-1 min-w-[180px] px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
              />
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Short description"
                className="flex-1 min-w-[200px] px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
              >
                Add Category
              </button>
            </form>

            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl divide-y divide-[#141715]/8">
              {categories.map((c) =>
                editingCategory?.id === c.id ? (
                  <form
                    key={c.id}
                    className="p-4 flex flex-wrap items-center gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await authFetch(`/api/admin/categories/${c.id}`, {
                        method: 'PUT',
                        body: JSON.stringify(editingCategory),
                      });
                      if (!res.ok) {
                        const data = await res.json().catch(() => ({}));
                        showToast(data.error || 'Could not save the category.');
                        return;
                      }
                      setEditingCategory(null);
                      await loadDashboard();
                      onCatalogMutated();
                      showToast('Category updated.');
                    }}
                  >
                    <input
                      type="text"
                      required
                      aria-label="Category name"
                      value={editingCategory.name}
                      onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                      className="flex-1 min-w-[160px] px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                    <input
                      type="text"
                      aria-label="Category description"
                      value={editingCategory.description}
                      onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                      className="flex-1 min-w-[180px] px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                    <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer">
                      Save
                    </button>
                    <button type="button" onClick={() => setEditingCategory(null)} className="text-xs text-[#141715]/70 hover:underline cursor-pointer">
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-sm text-[#141715]">{c.name}</div>
                      <div className="text-xs text-[#141715]/60">{c.description}</div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingCategory(c)}
                        className="text-xs font-semibold text-[#0B3B2B] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
                          await loadDashboard();
                          onCatalogMutated();
                          showToast('Category deleted.');
                        }}
                        className="text-xs text-[#991B1B] hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ),
              )}
            </div>
          </div>
        ) : activeTab === 'inventory' ? (
          <div className="space-y-5 max-w-5xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-3xl font-semibold text-[#141715]">
                Inventory Control
              </h1>
              {lowStockVariants.length > 0 && (
                <a
                  href={`https://wa.me/${(settings?.whatsappNumber ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(
                    `Low Stock Alert (${settings?.shopName ?? 'Al-Hafiz Perfume'}):\n${lowStockVariants
                      .map((lv) => `• ${lv.productName} (${lv.sizeLabel}): ${lv.stockQuantity} left`)
                      .join('\n')}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E]"
                >
                  Send Low-Stock Alert ({lowStockVariants.length}) on WhatsApp
                </a>
              )}
            </div>
            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F9F6F0] border-b border-[#141715]/10 text-[#141715]/65">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Size</th>
                    <th className="py-3 px-4">Price</th>
                    <th className="py-3 px-4">Stock</th>
                    <th className="py-3 px-4 text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141715]/8 tabular-nums">
                  {products.flatMap((p) =>
                    p.variants.map((v) => (
                      <tr key={v.id}>
                        <td className="py-3 px-4 font-medium">{p.name}</td>
                        <td className="py-3 px-4">{v.sizeLabel}</td>
                        <td className="py-3 px-4">{formatINR(v.price)}</td>
                        <td className="py-3 px-4">
                          <span
                            className={
                              v.stockQuantity <= 5
                                ? 'text-[#991B1B] font-bold'
                                : 'text-[#0B3B2B] font-semibold'
                            }
                          >
                            {v.stockQuantity} units
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/admin/inventory/${v.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ adjustBy: 10 }),
                              });
                              await loadDashboard();
                              onCatalogMutated();
                              showToast(`Added +10 stock to ${p.name} (${v.sizeLabel})`);
                            }}
                            className="px-2.5 py-1 bg-[#0B3B2B] text-white rounded text-[11px] font-semibold cursor-pointer"
                          >
                            +10 Restock
                          </button>
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'community' ? (
          <div className="space-y-6 max-w-4xl">
            <h1 className="font-display text-3xl font-semibold text-[#141715]">
              Community & Customer Reviews
            </h1>

            {/* Post Announcement / Festival Offer */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await authFetch('/api/admin/community', {
                  method: 'POST',
                  body: JSON.stringify({
                    title: announceTitle,
                    body: announceBody,
                    postType: announceType,
                  }),
                });
                setAnnounceTitle('');
                setAnnounceBody('');
                await loadDashboard();
                onCatalogMutated();
                showToast('Published to community.');
              }}
              className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-3"
            >
              <div className="text-xs font-semibold text-[#141715]/75">
                Publish New Attar Announcement or Festival Offer
              </div>
              <div className="flex gap-3">
                <input
                  type="text"
                  required
                  value={announceTitle}
                  onChange={(e) => setAnnounceTitle(e.target.value)}
                  placeholder="Announcement Title"
                  className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                />
                <select
                  value={announceType}
                  onChange={(e) => setAnnounceType(e.target.value as 'announcement' | 'offer')}
                  className="px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                >
                  <option value="announcement">Announcement</option>
                  <option value="offer">Festival Offer</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={announceBody}
                onChange={(e) => setAnnounceBody(e.target.value)}
                placeholder="Share batch news or seasonal discount..."
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
              >
                Publish Post
              </button>
            </form>

            <div className="space-y-3">
              {communityPosts.map((post) => (
                <div
                  key={post.id}
                  className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#141715]">{post.title}</span>
                      {!post.isApproved && (
                        <span className="text-[10px] font-semibold text-[#92400E] bg-[#FEF3C7] px-1.5 py-0.5 rounded">
                          Pending approval
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {post.isAdminPost && (
                        <button
                          type="button"
                          onClick={() => setEditingPost(editingPost?.id === post.id ? null : post)}
                          className="font-semibold text-[#0B3B2B] cursor-pointer"
                        >
                          {editingPost?.id === post.id ? 'Cancel' : 'Edit'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/community/${post.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isApproved: !post.isApproved }),
                          });
                          await loadDashboard();
                          onCatalogMutated();
                        }}
                        className="font-semibold text-[#0B3B2B] cursor-pointer"
                      >
                        {post.isApproved ? 'Hide' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/admin/community/${post.id}`, { method: 'DELETE' });
                          await loadDashboard();
                          onCatalogMutated();
                        }}
                        className="text-[#991B1B] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  {editingPost?.id === post.id ? (
                    <form
                      className="space-y-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const res = await authFetch(`/api/admin/community/${post.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            title: editingPost.title,
                            body: editingPost.body,
                            postType: editingPost.postType,
                          }),
                        });
                        if (!res.ok) {
                          const data = await res.json().catch(() => ({}));
                          showToast(data.error || 'Could not save the post.');
                          return;
                        }
                        setEditingPost(null);
                        await loadDashboard();
                        onCatalogMutated();
                        showToast('Post updated.');
                      }}
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          aria-label="Post title"
                          value={editingPost.title}
                          onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                        />
                        <select
                          aria-label="Post type"
                          value={editingPost.postType}
                          onChange={(e) =>
                            setEditingPost({ ...editingPost, postType: e.target.value as 'announcement' | 'offer' })
                          }
                          className="px-2 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                        >
                          <option value="announcement">Announcement</option>
                          <option value="offer">Festival Offer</option>
                        </select>
                      </div>
                      <textarea
                        rows={3}
                        required
                        aria-label="Post message"
                        value={editingPost.body}
                        onChange={(e) => setEditingPost({ ...editingPost, body: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                      />
                      <button type="submit" className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B3B2B] text-white cursor-pointer">
                        Save changes
                      </button>
                    </form>
                  ) : (
                    <p className="text-[#141715]/75 whitespace-pre-line">{post.body}</p>
                  )}
                  {post.replyText && (
                    <p className="text-[#0B3B2B] bg-[#F9F6F0] p-2 rounded">
                      Reply: {post.replyText}
                    </p>
                  )}
                  {!post.isAdminPost && (
                    <div className="pt-2 border-t border-[#141715]/8 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={replyDrafts[post.id] ?? post.replyText ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Write perfumer reply..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                        />
                        <button
                          type="button"
                          disabled={loadingAiId === `reply-${post.id}`}
                          onClick={async () => {
                            setLoadingAiId(`reply-${post.id}`);
                            try {
                              const res = await authFetch('/api/ai/draft-community-reply', {
                                method: 'POST',
                                body: JSON.stringify({ title: post.title, body: post.body }),
                              });
                              const data = await res.json();
                              if (!res.ok) throw new Error(data.error || 'Draft failed');
                              setReplyDrafts((prev) => ({ ...prev, [post.id]: data.draft }));
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'AI draft failed.');
                            } finally {
                              setLoadingAiId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#D4AF63]/60 text-[#8E6923] cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{loadingAiId === `reply-${post.id}` ? 'Drafting...' : 'AI Draft'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const txt = (replyDrafts[post.id] ?? '').trim();
                            await authFetch(`/api/admin/community/${post.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ replyText: txt, isApproved: true }),
                            });
                            await loadDashboard();
                            onCatalogMutated();
                            showToast('Reply saved & post approved.');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B3B2B] text-white cursor-pointer"
                        >
                          Save & Approve
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-xl font-semibold">Product Reviews Moderation</h2>
              {reviews.map((r) => (
                <div
                  key={r.id}
                  className="py-2.5 border-b border-[#141715]/8 flex items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <span className="font-semibold">{r.authorName}</span> ({r.rating}★): {r.comment}
                    {!r.isApproved && (
                      <span className="ml-2 text-[10px] font-semibold text-[#92400E] bg-[#FEF3C7] px-1.5 py-0.5 rounded">
                        Pending approval
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/admin/reviews/${r.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isApproved: !r.isApproved }),
                      });
                      await loadDashboard();
                      onCatalogMutated();
                    }}
                    className="font-semibold text-[#0B3B2B] shrink-0 cursor-pointer"
                  >
                    {r.isApproved ? 'Hide' : 'Approve'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'reports' ? (
          <div className="space-y-6 max-w-5xl">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-3xl font-semibold text-[#141715]">
                Sales Reports
              </h1>
              <button
                type="button"
                onClick={handleExportSalesCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Sales CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
              {(['COD', 'UPI', 'RAZORPAY'] as const).map((method) => {
                const methodOrders = orders.filter(
                  (o) => o.paymentMethod === method && o.orderStatus !== 'Cancelled',
                );
                const sum = methodOrders.reduce((acc, o) => acc + o.totalAmount, 0);
                return (
                  <div
                    key={method}
                    className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5"
                  >
                    <div className="text-xs text-[#141715]/55">{method} Revenue</div>
                    <div className="font-display text-2xl font-semibold text-[#141715] mt-1">
                      {formatINR(sum)}
                    </div>
                    <div className="text-xs text-[#141715]/60 mt-1">
                      {methodOrders.length} orders
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : activeTab === 'settings' && settingsForm ? (
          <div className="space-y-8 max-w-4xl">
            <h1 className="font-display text-3xl font-semibold text-[#141715]">
              Store Settings
            </h1>

            <div className="bg-[#FFFFFF] border border-[#0B3B2B]/20 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[#141715]/75">
                Header, banner, home page, footer, guides, policies and the About page are in the Website Editor.
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('website')}
                className="px-3 py-2 font-semibold rounded-lg bg-[#0B3B2B] text-white cursor-pointer"
              >
                Open Website Editor
              </button>
            </div>

            {(!settingsForm.upiId.trim() ||
              settingsForm.upiId.trim().toLowerCase() === 'alhafizperfume@okicici' ||
              !settingsForm.whatsappNumber.trim() ||
              settingsForm.whatsappNumber.replace(/\D/g, '') === '919825012345' ||
              !settingsForm.supportEmail.trim() ||
              !settingsForm.address.trim()) && (
              <div className="bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] rounded-xl p-4 text-xs leading-relaxed">
                <strong>Before going live:</strong> Fill in your real WhatsApp number, support email, business address and business hours below so contact links, policies, and customer messages reach you directly. Add your About page story in the Website Editor. Also review sample orders and products you don’t plan to sell.
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await authFetch('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify(
                    Object.fromEntries(SETTINGS_TAB_FIELDS.map((key) => [key, settingsForm[key]])),
                  ),
                });
                if (res.ok) {
                  await loadDashboard();
                  onCatalogMutated();
                  showToast('Store settings saved.');
                } else {
                  const errData = await res.json().catch(() => ({}));
                  showToast(errData.error || 'Could not save settings.');
                }
              }}
              className="space-y-6"
            >
              {/* 1. Brand & Contact Info */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#141715]">
                  Brand & Contact Information
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Shop Name (Header & Footer Logo Text)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.shopName}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, shopName: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Brand Tagline
                    </label>
                    <input
                      type="text"
                      value={settingsForm.tagline}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, tagline: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Support Email
                    </label>
                    <input
                      type="email"
                      value={settingsForm.supportEmail}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                      }
                      placeholder="support@yourdomain.com"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      WhatsApp Number (digits with country code, e.g. 91XXXXXXXXXX)
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={settingsForm.whatsappNumber}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })
                      }
                      placeholder="91XXXXXXXXXX"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Display Phone Number (shown in Footer)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.phoneDisplay ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, phoneDisplay: e.target.value })
                      }
                      placeholder="+91 XXXXX XXXXX"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Business Hours
                    </label>
                    <input
                      type="text"
                      value={settingsForm.businessHours ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, businessHours: e.target.value })
                      }
                      placeholder="Mon–Sat, 10 AM – 8 PM IST"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Business Address
                  </label>
                  <textarea
                    rows={2}
                    value={settingsForm.address}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, address: e.target.value })
                    }
                    placeholder="Street, City, State, PIN"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
              </div>

              {/* 2. Delivery & Payments */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#141715]">
                  Delivery & Payments
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Shop UPI ID (auto-generates QR code with exact order amount)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.upiId}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, upiId: e.target.value })
                      }
                      placeholder="yourname@oksbi"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 bg-[#F9F6F0] border border-[#141715]/12 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                    {settingsForm.upiQrImageUrl ? (
                      <img
                        src={settingsForm.upiQrImageUrl}
                        alt="Uploaded UPI QR code"
                        className="w-28 h-28 object-contain rounded-lg border border-[#141715]/10 bg-white p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-28 h-28 rounded-lg border border-dashed border-[#141715]/25 bg-white/70 flex items-center justify-center text-[11px] text-center text-[#141715]/50 px-2 shrink-0">
                        Auto QR from UPI ID
                      </div>
                    )}
                    <div className="space-y-2 text-xs">
                      <div className="font-semibold text-[#141715]">
                        Custom UPI QR Code Image (Optional)
                      </div>
                      <p className="text-[#141715]/65 leading-relaxed">
                        Upload your PhonePe / GPay / Paytm merchant QR image (PNG, JPG, or WebP, max 2 MB). If left empty, checkout automatically generates a live QR code from your Shop UPI ID with the exact order total pre-filled.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B3B2B] text-white font-semibold cursor-pointer hover:bg-[#092A20]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload QR Image</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              if (file.size > 2 * 1024 * 1024) {
                                showToast('QR image must be 2 MB or smaller.');
                                return;
                              }
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') {
                                  setSettingsForm((prev) =>
                                    prev ? { ...prev, upiQrImageUrl: reader.result as string } : prev,
                                  );
                                }
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                        {settingsForm.upiQrImageUrl && (
                          <button
                            type="button"
                            onClick={() => setSettingsForm({ ...settingsForm, upiQrImageUrl: '' })}
                            className="px-3 py-1.5 rounded-lg border border-[#991B1B]/30 text-[#991B1B] font-semibold cursor-pointer hover:bg-[#FEE2E2]"
                          >
                            Remove Custom QR
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Free Shipping Threshold (₹, 0 = disabled)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.freeDeliveryThreshold}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          freeDeliveryThreshold: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Standard Delivery Charge (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.standardDeliveryCharge}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          standardDeliveryCharge: Number(e.target.value),
                        })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Store State (for delivery estimate)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.storeState ?? 'Gujarat'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, storeState: e.target.value })
                      }
                      placeholder="Gujarat"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Same-State Estimated Days
                    </label>
                    <input
                      type="text"
                      value={settingsForm.sameStateDeliveryDays ?? '2–4'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, sameStateDeliveryDays: e.target.value })
                      }
                      placeholder="2–4"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Rest of India Estimated Days
                    </label>
                    <input
                      type="text"
                      value={settingsForm.otherStateDeliveryDays ?? '4–7'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, otherStateDeliveryDays: e.target.value })
                      }
                      placeholder="4–7"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-6 pt-2 text-xs font-medium text-[#141715]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.razorpayEnabled)}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, razorpayEnabled: e.target.checked })
                      }
                    />
                    <span>Enable Razorpay Checkout</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm.codEnabled)}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, codEnabled: e.target.checked })
                      }
                    />
                    <span>Enable Cash on Delivery (COD)</span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-3 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg hover:bg-[#092A20] cursor-pointer"
              >
                Save Settings
              </button>
            </form>

            <div className="bg-[#FFFFFF] border border-[#0B3B2B]/20 rounded-xl p-6 space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#141715]">
                Admin Access
              </h2>
              <p className="text-xs text-[#141715]/70 leading-relaxed">
                Only the store admin can sign in to the Shopkeeper Studio. The admin username and password are set in your environment settings (ADMIN_USERNAME and ADMIN_PASSWORD), never in the app&apos;s code.
              </p>
            </div>
          </div>
        ) : activeTab === 'coupons' ? (
          <CouponsPanel onNotify={showToast} />
        ) : activeTab === 'insights' ? (
          <InsightsPanel orders={orders} />
        ) : activeTab === 'customers' ? (
          <CustomersPanel orders={orders} shopName={settings?.shopName ?? 'Al-Hafiz Perfume'} />
        ) : activeTab === 'requests' ? (
          <RequestsPanel onNotify={showToast} />
        ) : activeTab === 'activity' ? (
          <ActivityPanel onNotify={showToast} />
        ) : activeTab === 'faqs' ? (
          <div className="space-y-6 max-w-4xl">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#141715]">
                Help Chat FAQs
              </h1>
              <p className="text-xs text-[#141715]/65 mt-1">
                Add instant answers for the Help Chat in English, Hindi, and Gujarati (no API cost).
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!faqKeywords.trim() || !faqAnswerEn.trim()) return;
                const payload = {
                  keywords: faqKeywords.trim(),
                  answerEn: faqAnswerEn.trim(),
                  answerHi: faqAnswerHi.trim(),
                  answerGu: faqAnswerGu.trim(),
                  isActive: faqActive,
                };
                const res = await authFetch(
                  editingFaqId ? `/api/admin/faqs/${editingFaqId}` : '/api/admin/faqs',
                  {
                    method: editingFaqId ? 'PUT' : 'POST',
                    body: JSON.stringify(payload),
                  },
                );
                if (res.ok) {
                  setEditingFaqId(null);
                  setFaqKeywords('');
                  setFaqAnswerEn('');
                  setFaqAnswerHi('');
                  setFaqAnswerGu('');
                  setFaqActive(true);
                  await loadDashboard();
                  onCatalogMutated();
                  showToast(editingFaqId ? 'FAQ updated.' : 'FAQ added.');
                } else {
                  const err = await res.json().catch(() => ({}));
                  showToast(err.error || 'Could not save FAQ.');
                }
              }}
              className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold">
                  {editingFaqId ? 'Edit FAQ Entry' : 'Add New FAQ Entry'}
                </h2>
                {editingFaqId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFaqId(null);
                      setFaqKeywords('');
                      setFaqAnswerEn('');
                      setFaqAnswerHi('');
                      setFaqAnswerGu('');
                      setFaqActive(true);
                    }}
                    className="text-xs text-[#141715]/60 hover:text-[#141715] underline cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                  Trigger Keywords (comma-separated, e.g. longevity, kitne ghante, last, ketla kalak)
                </label>
                <input
                  type="text"
                  required
                  value={faqKeywords}
                  onChange={(e) => setFaqKeywords(e.target.value)}
                  placeholder="longevity, long lasting, kitne ghante, ketla kalak"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Answer — English *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={faqAnswerEn}
                    onChange={(e) => setFaqAnswerEn(e.target.value)}
                    placeholder="Pure alcohol-free attars typically last 8–12 hours on skin..."
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Answer — हिंदी (Hindi / Hinglish)
                  </label>
                  <textarea
                    rows={2}
                    value={faqAnswerHi}
                    onChange={(e) => setFaqAnswerHi(e.target.value)}
                    placeholder="Optional Hindi reply (falls back to English if blank)"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Answer — ગુજરાતી (Gujarati)
                  </label>
                  <textarea
                    rows={2}
                    value={faqAnswerGu}
                    onChange={(e) => setFaqAnswerGu(e.target.value)}
                    placeholder="Optional Gujarati reply (falls back to English if blank)"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#141715]/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={faqActive}
                    onChange={(e) => setFaqActive(e.target.checked)}
                    className="rounded border-[#141715]/25"
                  />
                  <span>Active in chatbot</span>
                </label>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
                >
                  {editingFaqId ? 'Update FAQ' : 'Save FAQ'}
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {faqs.length === 0 ? (
                <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 text-xs text-[#141715]/60">
                  No custom FAQs yet. Add one above to give customers instant answers in the Help Chat.
                </div>
              ) : (
                faqs.map((faq) => (
                  <div
                    key={faq.id}
                    className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-[#0B3B2B]">
                            {faq.keywords}
                          </span>
                          {!faq.isActive && (
                            <span className="text-[10px] font-semibold text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded">
                              Paused
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#141715]/80">
                          <strong>EN:</strong> {faq.answerEn}
                        </p>
                        {faq.answerHi && (
                          <p className="text-xs text-[#141715]/75">
                            <strong>हिं:</strong> {faq.answerHi}
                          </p>
                        )}
                        {faq.answerGu && (
                          <p className="text-xs text-[#141715]/75">
                            <strong>ગુજ:</strong> {faq.answerGu}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFaqId(faq.id);
                            setFaqKeywords(faq.keywords);
                            setFaqAnswerEn(faq.answerEn);
                            setFaqAnswerHi(faq.answerHi);
                            setFaqAnswerGu(faq.answerGu);
                            setFaqActive(faq.isActive);
                          }}
                          aria-label="Edit FAQ"
                          className="p-2 rounded-lg text-[#141715]/70 hover:bg-[#F9F6F0] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authFetch(`/api/admin/faqs/${faq.id}`, {
                              method: 'DELETE',
                            });
                            if (res.ok) {
                              await loadDashboard();
                              onCatalogMutated();
                              showToast('FAQ deleted.');
                            }
                          }}
                          aria-label="Delete FAQ"
                          className="p-2 rounded-lg text-[#991B1B] hover:bg-[#FEE2E2]/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {settings && (
          <div className={activeTab === 'website' ? '' : 'hidden'}>
            <WebsiteEditor
              settings={settings}
              categories={categories}
              showToast={showToast}
              onDirtyChange={(dirty) => {
                websiteDirtyRef.current = dirty;
              }}
              onSaved={async () => {
                await loadDashboard();
                onCatalogMutated();
              }}
            />
          </div>
        )}

        {/* Bulk CSV Modal */}
        {showCsvModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-[#F9F6F0] rounded-2xl max-w-xl w-full p-6 space-y-4">
              <h3 className="font-display text-2xl font-semibold">Bulk CSV Product Import</h3>
              <p className="text-xs text-[#141715]/65">
                Paste CSV rows with columns: name, category, fragranceFamily, intensity, price6ml, stock, description
              </p>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 text-xs font-mono rounded-xl border border-[#141715]/15 bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-[#141715]/15 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkCsvImport}
                  className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
                >
                  Import Rows
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Multilingual AI Copy Modal */}
        {multilingualModal && (
          <div
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setMultilingualModal(null)}
          >
            <div
              className="bg-[#F9F6F0] rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-2xl font-semibold text-[#141715]">
                {multilingualModal.productName} — Multilingual Copy
              </h3>
              {[
                { label: 'English', text: multilingualModal.english },
                { label: 'Hindi (हिन्दी)', text: multilingualModal.hindi },
                { label: 'Gujarati (ગુજરાતી)', text: multilingualModal.gujarati },
              ].map((lang) => (
                <div key={lang.label} className="bg-white border border-[#141715]/10 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B3B2B]">
                    <span>{lang.label}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(lang.text);
                        showToast(`${lang.label} copy copied.`);
                      }}
                      className="underline cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                  <p className="text-sm text-[#141715]/80 leading-relaxed">{lang.text}</p>
                </div>
              ))}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setMultilingualModal(null)}
                  className="px-4 py-2 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Printable GST Tax Invoice Modal */}
        {invoiceOrder && (() => {
          const gst = calculateInclusiveGst(invoiceOrder.totalAmount, invoiceGstRate);
          return (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
              onClick={() => setInvoiceOrder(null)}
            >
              <div
                className="bg-white rounded-2xl max-w-lg w-full p-8 space-y-4 text-xs shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex justify-between border-b pb-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8E6923]">
                      Tax Invoice (GST Inclusive)
                    </p>
                    <h3 className="font-display text-2xl font-semibold">{settings?.shopName}</h3>
                    <p className="text-[#141715]/60">{settings?.address}</p>
                    <p className="text-[#141715]/60">{settings?.supportEmail}</p>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold">INV-{invoiceOrder.orderCode}</div>
                    <div>{new Date(invoiceOrder.createdAt).toLocaleDateString('en-IN')}</div>
                    <div className="text-[#141715]/60 mt-1">HSN: 3303</div>
                  </div>
                </div>

                <div>
                  <div className="font-semibold">Bill & Ship To:</div>
                  <div>{invoiceOrder.customerName} ({invoiceOrder.customerPhone})</div>
                  <div>
                    {invoiceOrder.deliveryAddress}, {invoiceOrder.city}, {invoiceOrder.state}{' '}
                    {invoiceOrder.pincode}
                  </div>
                </div>

                <div className="border-t border-b py-3 space-y-1.5 tabular-nums">
                  {invoiceOrder.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        {item.productName} ({item.sizeLabel}) × {item.quantity}
                      </span>
                      <span>{formatINR(item.lineTotal)}</span>
                    </div>
                  ))}
                  {invoiceOrder.discountAmount > 0 && (
                    <div className="flex justify-between text-[#0B3B2B]">
                      <span>Discount ({invoiceOrder.couponCode})</span>
                      <span>−{formatINR(invoiceOrder.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#141715]/65">
                    <span>Shipping</span>
                    <span>{invoiceOrder.deliveryCharge === 0 ? 'Complimentary' : formatINR(invoiceOrder.deliveryCharge)}</span>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-[#141715]/70 tabular-nums">
                  <div className="flex justify-between">
                    <span>Taxable Value</span>
                    <span>₹{gst.taxableValue.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>CGST ({invoiceGstRate / 2}%)</span>
                    <span>₹{gst.cgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>SGST ({invoiceGstRate / 2}%)</span>
                    <span>₹{gst.sgst.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex justify-between font-bold text-sm pt-2 border-t tabular-nums">
                  <span>Grand Total ({invoiceOrder.paymentMethod})</span>
                  <span>{formatINR(invoiceOrder.totalAmount)}</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 no-print">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[#141715]/60">GST Rate:</span>
                    {([5, 18] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setInvoiceGstRate(r)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          invoiceGstRate === r
                            ? 'bg-[#0B3B2B] text-white'
                            : 'bg-[#F1ECE1] text-[#141715]/70'
                        }`}
                      >
                        {r}%
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(null)}
                      className="px-4 py-2 border rounded-lg cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2 bg-[#0B3B2B] text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Print / Save PDF
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </main>
    </div>
  );
}
