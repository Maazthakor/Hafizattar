import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  BarChart3,
  Bot,
  Camera,
  Copy,
  Download,
  FolderTree,
  LogOut,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Printer,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  Warehouse,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';
import { formatINR } from '../lib/imageUtils';
import { calculateInclusiveGst } from '../lib/storeLogic';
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
  | 'settings';

export function ShopkeeperDashboard({
  onBackToStore,
  onCatalogMutated,
}: ShopkeeperDashboardProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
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

  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceBody, setAnnounceBody] = useState('');
  const [announceType, setAnnounceType] = useState<'announcement' | 'offer'>('announcement');

  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'shopkeeper' | 'super_admin'>('shopkeeper');

  const [settingsForm, setSettingsForm] = useState<ShopSettingsDTO | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadDashboard = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/admin/dashboard');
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
    if (authReady && user) {
      loadDashboard();
    }
  }, [authReady, user]);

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
      `Assalamu Alaikum ${ord.customerName},\nUpdate from *${settings?.shopName ?? 'Al-Hafiz Perfume'}*: your order *${ord.orderCode}* (${formatINR(ord.totalAmount)}) ${statusLine[ord.orderStatus]}\n\nTrack your order anytime:\n${trackUrl}`,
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
    }
  };

  const handleBulkCsvImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    const headers = lines[0].split(',').map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',');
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
    if (res.ok) {
      setShowCsvModal(false);
      await loadDashboard();
      onCatalogMutated();
      showToast(`Imported ${rows.length} product(s).`);
    }
  };

  const handleExportSalesCsv = () => {
    const header = 'OrderCode,Customer,Phone,City,TotalINR,PaymentMethod,PaymentStatus,OrderStatus,Date\n';
    const body = orders
      .map(
        (o) =>
          `${o.orderCode},"${o.customerName}",${o.customerPhone},"${o.city}",${o.totalAmount},${o.paymentMethod},${o.paymentStatus},${o.orderStatus},${o.createdAt}`,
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

  if (!user) {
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
              Sign in with the authorized store owner Google account (<span className="font-mono text-xs text-[#141715]">thakormaaz@gmail.com</span>) to edit header, footer, products, stock, and orders.
            </p>
          </div>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="w-full py-3 px-4 text-sm font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] cursor-pointer"
          >
            Sign in with Google
          </button>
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

  if ((user.email ?? '').trim().toLowerCase() !== 'thakormaaz@gmail.com') {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className="bg-[#FFFFFF] border border-[#991B1B]/25 rounded-2xl max-w-md w-full p-8 text-center space-y-5 shadow-sm">
          <h1 className="font-display text-2xl font-semibold text-[#991B1B]">
            Access Denied
          </h1>
          <p className="text-sm text-[#141715]/75 leading-relaxed">
            Signed in as <span className="font-mono text-xs">{user.email}</span>. This storefront admin panel is strictly locked to <span className="font-mono text-xs font-semibold">thakormaaz@gmail.com</span> only.
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await logOut();
                await signInWithGoogle();
              }}
              className="w-full py-2.5 px-4 text-sm font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] cursor-pointer"
            >
              Switch Google Account
            </button>
            <button
              type="button"
              onClick={async () => {
                await logOut();
                onBackToStore();
              }}
              className="text-xs font-medium text-[#141715]/65 hover:text-[#141715] underline cursor-pointer"
            >
              Sign Out & Return to Storefront
            </button>
          </div>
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
    { id: 'upload', label: 'Photo Upload', icon: <Camera className="w-4 h-4" /> },
    { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" /> },
    { id: 'orders', label: `Orders (${pendingOrdersCount})`, icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventory', icon: <Warehouse className="w-4 h-4" /> },
    { id: 'community', label: 'Community', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'faqs', label: 'Bot FAQs', icon: <Bot className="w-4 h-4" /> },
    { id: 'reports', label: 'Sales Reports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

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
          <div className="text-xs text-[#F9F6F0]/60 mt-1 truncate">{user.email}</div>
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
            onClick={onBackToStore}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#F9F6F0]/80 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Live Store</span>
          </button>
          <button
            type="button"
            onClick={() => logOut()}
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
              onClick={onBackToStore}
              className="px-3 py-1.5 text-xs bg-white/10 rounded-lg"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={() => logOut()}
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
          <div className="fixed bottom-5 right-5 z-50 bg-[#0B3B2B] text-[#F9F6F0] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg">
            {toast}
          </div>
        )}

        {error && (
          <div className="mb-6 bg-[#FEE2E2] text-[#991B1B] px-4 py-3 rounded-xl text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => logOut()}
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
                    src={p.images[0]?.url}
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

            <div className="space-y-4">
              {orders.map((ord) => (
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
              {categories.map((c) => (
                <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-[#141715]">{c.name}</div>
                    <div className="text-xs text-[#141715]/60">{c.description}</div>
                  </div>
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
              ))}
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
                                body: JSON.stringify({ stockQuantity: v.stockQuantity + 10 }),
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
                  <p className="text-[#141715]/75">{post.body}</p>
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
              Store Settings, Header & Footer
            </h1>

            {(!settingsForm.upiId.trim() ||
              settingsForm.upiId.trim().toLowerCase() === 'alhafizperfume@okicici' ||
              !settingsForm.whatsappNumber.trim() ||
              settingsForm.whatsappNumber.replace(/\D/g, '') === '919825012345' ||
              !settingsForm.supportEmail.trim() ||
              !settingsForm.address.trim()) && (
              <div className="bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] rounded-xl p-4 text-xs leading-relaxed">
                <strong>Before going live:</strong> Fill in your real WhatsApp number, support email, business address, business hours, and About page story below so contact links, policies, and customer messages reach you directly. Also review sample orders and products you don’t plan to sell.
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await authFetch('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify(settingsForm),
                });
                if (res.ok) {
                  await loadDashboard();
                  onCatalogMutated();
                  showToast('Store settings, header & footer saved.');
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

              {/* 2. Header & Navigation */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#141715]">
                  Header & Navigation Bar
                </h2>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Top Announcement / Promo Banner (leave blank to hide)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.promoBannerText}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, promoBannerText: e.target.value })
                    }
                    placeholder="e.g. Free shipping on orders above ₹1,500"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Nav Link 1 (Collection)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.headerNavCollection ?? 'Collection'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, headerNavCollection: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Nav Link 2 (Finder)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.headerNavFinder ?? 'Fragrance Finder'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, headerNavFinder: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Nav Link 3 (Gifts)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.headerNavGifts ?? 'Gift Sets'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, headerNavGifts: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Nav Link 4 (Community)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.headerNavCommunity ?? 'Community'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, headerNavCommunity: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Nav Link 5 (Admin)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.headerNavAdmin ?? 'Shopkeeper'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, headerNavAdmin: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Bag Button Label
                    </label>
                    <input
                      type="text"
                      value={settingsForm.headerBagLabel ?? 'Bag'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, headerBagLabel: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Hero Banner */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#141715]">
                  Hero Section
                </h2>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Eyebrow Text (above headline)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.heroEyebrow ?? ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroEyebrow: e.target.value })
                    }
                    placeholder="Optional short line above headline"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Hero Headline
                  </label>
                  <input
                    type="text"
                    value={settingsForm.heroHeadline}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroHeadline: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Hero Subheadline
                  </label>
                  <textarea
                    rows={2}
                    value={settingsForm.heroSubheadline}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroSubheadline: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Primary Button Label
                    </label>
                    <input
                      type="text"
                      value={settingsForm.heroCtaText ?? 'Explore Collection'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, heroCtaText: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Secondary Button Label
                    </label>
                    <input
                      type="text"
                      value={settingsForm.heroSecondaryCtaText ?? 'Fragrance Finder'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, heroSecondaryCtaText: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Hero Highlights (separate items with ·)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.heroHighlights ?? '100% Alcohol-Free Oils · 3ml to 24ml Crystal Flacons · One-Minute Guest Checkout'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroHighlights: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
              </div>

              {/* 4. Footer & Social Links */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#141715]">
                  Footer & Social Links
                </h2>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Footer About Description (optional — defaults to Tagline + Address)
                  </label>
                  <textarea
                    rows={2}
                    value={settingsForm.footerDescription ?? ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, footerDescription: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Newsletter Title
                    </label>
                    <input
                      type="text"
                      value={settingsForm.footerNewsletterTitle ?? 'Private Reserve Batch Alerts'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, footerNewsletterTitle: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Newsletter Subtitle
                    </label>
                    <input
                      type="text"
                      value={settingsForm.footerNewsletterSubtitle ?? 'Receive seasonal Taif rose harvest & aged oud release notes.'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, footerNewsletterSubtitle: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Copyright Line (optional)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.footerCopyrightText ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, footerCopyrightText: e.target.value })
                      }
                      placeholder={`© ${new Date().getFullYear()} ${settingsForm.shopName}. All rights reserved.`}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Footer Bottom-Right Text
                    </label>
                    <input
                      type="text"
                      value={settingsForm.footerBottomText ?? 'Pure Alcohol-Free Attars · Razorpay & UPI Online Checkout'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, footerBottomText: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Instagram URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.instagramUrl ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, instagramUrl: e.target.value })
                      }
                      placeholder="https://instagram.com/..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Facebook URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.facebookUrl ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, facebookUrl: e.target.value })
                      }
                      placeholder="https://facebook.com/..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      YouTube URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.youtubeUrl ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, youtubeUrl: e.target.value })
                      }
                      placeholder="https://youtube.com/..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Delivery & Payments */}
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

              {/* 6. Why Al-Hafiz Strip (Admin-editable; no hardcoded claims) */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#141715]">
                    “Why {settingsForm.shopName}” Strip
                  </h2>
                  <p className="text-xs text-[#141715]/65 mt-0.5">
                    Three short homepage points (how it’s made, purity, small batches). Leave blank to hide a point.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#141715]/70">
                      Point 1 Title
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whyPoint1Title ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whyPoint1Title: e.target.value })
                      }
                      placeholder="e.g., How it’s made"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                    <textarea
                      rows={3}
                      value={settingsForm.whyPoint1Body ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whyPoint1Body: e.target.value })
                      }
                      placeholder="Short factual note about your distillation or blending..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#141715]/70">
                      Point 2 Title
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whyPoint2Title ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whyPoint2Title: e.target.value })
                      }
                      placeholder="e.g., Oil purity"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                    <textarea
                      rows={3}
                      value={settingsForm.whyPoint2Body ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whyPoint2Body: e.target.value })
                      }
                      placeholder="Short factual note about ingredients or alcohol-free base..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#141715]/70">
                      Point 3 Title
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whyPoint3Title ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whyPoint3Title: e.target.value })
                      }
                      placeholder="e.g., Small batches"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                    <textarea
                      rows={3}
                      value={settingsForm.whyPoint3Body ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whyPoint3Body: e.target.value })
                      }
                      placeholder="Short factual note about bottling, sizes, or packing..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
              </div>

              {/* 7. About Page */}
              <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#141715]">
                    About Page (/about)
                  </h2>
                  <p className="text-xs text-[#141715]/65 mt-0.5">
                    Share your real story, shop location, and a photo of your counter or bottles.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      About Heading
                    </label>
                    <input
                      type="text"
                      value={settingsForm.aboutTitle ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, aboutTitle: e.target.value })
                      }
                      placeholder={`About ${settingsForm.shopName}`}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                      Store Location (overrides address on About page)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.aboutLocation ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, aboutLocation: e.target.value })
                      }
                      placeholder="Shop address, city, state"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141715]/70 mb-1">
                    Your Story (separate paragraphs with a blank line)
                  </label>
                  <textarea
                    rows={4}
                    value={settingsForm.aboutBody ?? ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, aboutBody: e.target.value })
                    }
                    placeholder="Write how your shop started, how you pick oils, and what customers can expect."
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
                  />
                </div>
                <div className="bg-[#F9F6F0] border border-[#141715]/12 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  {settingsForm.aboutImageUrl ? (
                    <img
                      src={settingsForm.aboutImageUrl}
                      alt="About page photo"
                      className="w-32 h-24 object-cover rounded-lg border border-[#141715]/10 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-32 h-24 rounded-lg border border-dashed border-[#141715]/25 bg-white/70 flex items-center justify-center text-[11px] text-center text-[#141715]/50 px-2 shrink-0">
                      No photo yet
                    </div>
                  )}
                  <div className="space-y-2 text-xs">
                    <div className="font-semibold text-[#141715]">About Page Photo</div>
                    <p className="text-[#141715]/65">
                      Upload a real photo (PNG, JPG, or WebP, max 2 MB).
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B3B2B] text-white font-semibold cursor-pointer hover:bg-[#092A20]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            if (file.size > 2 * 1024 * 1024) {
                              showToast('About photo must be 2 MB or smaller.');
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setSettingsForm((prev) =>
                                  prev ? { ...prev, aboutImageUrl: reader.result as string } : prev,
                                );
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {settingsForm.aboutImageUrl && (
                        <button
                          type="button"
                          onClick={() => setSettingsForm({ ...settingsForm, aboutImageUrl: '' })}
                          className="px-3 py-2 rounded-lg border border-[#991B1B]/30 text-[#991B1B] font-semibold cursor-pointer hover:bg-[#FEE2E2]"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-3 text-xs font-semibold bg-[#0B3B2B] text-white rounded-lg hover:bg-[#092A20] cursor-pointer"
              >
                Save All Store Settings
              </button>
            </form>

            <div className="bg-[#FFFFFF] border border-[#0B3B2B]/20 rounded-xl p-6 space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#141715]">
                Owner Access Lock
              </h2>
              <p className="text-xs text-[#141715]/70 leading-relaxed">
                Admin access for this storefront is strictly restricted to the verified Google account{' '}
                <span className="font-mono font-semibold text-[#0B3B2B]">thakormaaz@gmail.com</span>. No other email can sign in to the Shopkeeper Studio or modify store settings.
              </p>
            </div>
          </div>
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
