'use client';

import React, { useState, useEffect, useLayoutEffect, useRef, useTransition, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useQueryClient } from '@tanstack/react-query';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  CheckCircle2,
  Receipt,
  Zap,
  ArrowRight,
  RotateCcw,
  Loader2,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  Tag,
  Star,
  History,
  Ban,
  RefreshCw,
  Wifi,
  WifiOff,
  Database,
  Pill,
  FileText,
  X,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScannerInput, type Gs1ParsedMedicineData } from '@/components/ui/scanner-input';
import { productsApi, ProductData } from '@/features/inventory/services/products-api';
import { salesApi, SaleResponse } from '@/features/sales/services/sales-api';
import { customersApi, CustomerItem } from '@/features/customers/services/customers-api';
import { getMedicineIconConfig, formatUnitPlural, formatCategory } from '@/features/inventory/utils/inventory-formatters';
import { prescriptionsApi, PrescriptionData } from '@/features/prescriptions/services/prescriptions-api';
import { posLocalDataService } from '../services/pos-local-data.service';
import { DraftQuantityInput } from './draft-quantity-input';
import { PosPackSizeModal } from './pos-pack-size-modal';
import { PosLinkBarcodeModal } from './pos-link-barcode-modal';
import { PosCartSection } from './pos-cart-section';
import { PosPaymentSidebar } from './pos-payment-sidebar';

const CustomerModal = dynamic(
  () => import('@/features/customers/components/customer-modal').then((m) => m.CustomerModal),
  { ssr: false },
);
const OfflineSyncModal = dynamic(
  () => import('./offline-sync-modal').then((m) => m.OfflineSyncModal),
  { ssr: false },
);
const ReceiptModal = dynamic(
  () => import('./receipt-modal').then((m) => m.ReceiptModal),
  { ssr: false },
);
const RecentSalesModal = dynamic(
  () => import('./recent-sales-modal').then((m) => m.RecentSalesModal),
  { ssr: false },
);
import type { CartItem, CartTotals, PaymentMethod, UnitType, DiscountType } from '../types/pos-types';
import {
  getPackSize,
  getSingleUnitPrice,
  isValidDoctorName,
  getProductExpiryStatus,
  getSellableStock,
  getSellableLooseUnits,
  getTotalSellableUnits,
  getExpiredStock,
  getCommittedUnitsInCart,
  getMaxAllowedQuantity,
  getKhataBalanceBadge,
  resolveTaxRateFromCode,
} from '../utils/pos-helpers';
import { playScanSuccess, playScanError } from '../utils/pos-audio';
import { formatCurrency } from '@/lib/format';
import { getErrorMessage } from '@/lib/errors';
import { useStore } from '@/context/store-context';
import { useAuth } from '@/context/auth-context';
import { usePermissions } from '@/hooks/use-permissions';
import { useTaxRates } from '@/features/settings/hooks/use-settings-queries';
import { toast } from 'sonner';

export type { CartItem };

function highlightMatch(text: string, query: string) {
  if (!text || !query || !query.trim()) return text;
  const trimmed = query.trim();
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  if (parts.length === 1) return text;
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark key={i} className="bg-primary/25 text-primary rounded-[2px] not-italic font-bold">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

export function POSTerminal() {
  const queryClient = useQueryClient();
  const { activeStoreId, activeStore, isAllStores, stores, isStoreReady, currency } = useStore();
  const { user: currentUser } = useAuth();
  const { isOwner, isManager, canManageInventory } = usePermissions();
  const activeBranchId = !isAllStores && activeStoreId ? activeStoreId : activeStore?.id;
  const {
    data: branchTaxRatesData,
    isPending: isTaxRatesPending,
    isError: isTaxRatesError,
    refetch: refetchTaxRates,
  } = useTaxRates(activeBranchId, isStoreReady && Boolean(activeBranchId));
  const branchTaxRates = useMemo(() => branchTaxRatesData ?? [], [branchTaxRatesData]);
  const isTaxRatesReady =
    isStoreReady &&
    Boolean(activeBranchId) &&
    !isTaxRatesPending &&
    !isTaxRatesError &&
    branchTaxRatesData !== undefined;

  const resolveEffectiveTaxRate = useCallback(
    (taxCode?: string | null) =>
      resolveTaxRateFromCode(taxCode, {
        taxRates: branchTaxRates,
      }),
    [branchTaxRates],
  );

  const resolveEffectiveTaxRateRef = useRef(resolveEffectiveTaxRate);
  useEffect(() => {
    resolveEffectiveTaxRateRef.current = resolveEffectiveTaxRate;
  }, [resolveEffectiveTaxRate]);

  // Keep cart line tax previews synchronized when tax profiles finish loading or active branch changes
  useEffect(() => {
    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((item) => {
        const resolved = resolveEffectiveTaxRate(item.product.taxCode);
        if (item.taxRatePercent !== resolved) {
          changed = true;
          return { ...item, taxRatePercent: resolved };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [resolveEffectiveTaxRate]);

  // Cart & Search State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ProductData[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedResultIndex, setSelectedResultIndex] = useState(0);

  // Customer & Payment State
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerItem | null>(null);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerSearchResults, setCustomerSearchResults] = useState<CustomerItem[]>([]);
  const [isCustomerSearching, setIsCustomerSearching] = useState(false);
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [doctorName, setDoctorName] = useState('Self');
  const [isSelfDoctor, setIsSelfDoctor] = useState(true);
  const [loadedPrescription, setLoadedPrescription] = useState<PrescriptionData | null>(null);
  const [failedPrescriptionDispense, setFailedPrescriptionDispense] = useState<{
    prescriptionId: string;
    prescriptionNumber: string;
    saleId: string;
    receiptNumber: string;
    notes: string;
    items: Array<{ itemId: string; quantityDispensed: number }>;
  } | null>(null);
  const [isRetryingDispense, setIsRetryingDispense] = useState(false);
  // Controlled Substance Compliance: detect if cart contains any Schedule G/X controlled narcotics or tranquilizers
  const hasControlledMedicine = useMemo(
    () => cart.some((item) => Boolean(item.product.isControlledSubstance)),
    [cart],
  );
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'DIGITAL' | 'CREDIT'>('CASH');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [overallDiscount, setOverallDiscount] = useState<number>(0);
  const [overallDiscountType, setOverallDiscountType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const customerSearchRef = useRef<HTMLDivElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const doctorInputRef = useRef<HTMLInputElement>(null);
  const productSearchContainerRef = useRef<HTMLDivElement>(null);
  const searchResultsContainerRef = useRef<HTMLDivElement>(null);

  // Checkout State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState<SaleResponse | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);

  // Offline IndexedDB Queue State
  const [isOnline, setIsOnline] = useState(true);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState(false);
  const isSyncingRef = useRef(false);

  // Pack Size Edit Dialog State (replaces native prompt)
  const [packSizeModal, setPackSizeModal] = useState<{
    isOpen: boolean;
    itemIndex: number;
    productName: string;
    packSize: string;
  }>({
    isOpen: false,
    itemIndex: -1,
    productName: '',
    packSize: '100',
  });

  // Link Unregistered QR / Barcode to Existing Medicine Modal State
  const [linkCodeModal, setLinkCodeModal] = useState<{
    isOpen: boolean;
    scannedCode: string;
    parsedData?: Gs1ParsedMedicineData;
    query: string;
    results: ProductData[];
    isSearching: boolean;
    isLinking: boolean;
  }>({
    isOpen: false,
    scannedCode: '',
    parsedData: undefined,
    query: '',
    results: [],
    isSearching: false,
    isLinking: false,
  });

  useEffect(() => {
    if (!linkCodeModal.isOpen) return;
    const term = linkCodeModal.query.trim();
    if (!term) {
      setLinkCodeModal((prev) => ({ ...prev, results: [], isSearching: false }));
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLinkCodeModal((prev) => ({ ...prev, isSearching: true }));
      try {
        let results: ProductData[] = [];
        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

        if (isOnline) {
          try {
            const res = await productsApi.getProducts({
              search: term,
              storeId: !isAllStores && activeStoreId ? activeStoreId : undefined,
              limit: 10,
            });
            results = res?.data || [];
          } catch {
            // Online search failed; proceed to offline fallback
          }
        }

        // Offline or fallback to local IndexedDB catalog
        if (results.length === 0) {
          results = await posLocalDataService.searchLocalProducts(term);
        }

        if (!cancelled) {
          setLinkCodeModal((prev) => ({
            ...prev,
            results,
            isSearching: false,
          }));
        }
      } catch {
        if (!cancelled) {
          setLinkCodeModal((prev) => ({ ...prev, isSearching: false }));
        }
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [linkCodeModal.isOpen, linkCodeModal.query, activeStoreId, isAllStores]);

  const handleLinkCodeToProduct = async (product: ProductData) => {
    const code = linkCodeModal.scannedCode.trim();
    if (!code) return;
    setLinkCodeModal((prev) => ({ ...prev, isLinking: true }));
    try {
      // 1. Immediately update IndexedDB local cache so future offline scans match instantly
      const localUpdated = await posLocalDataService.updateLocalProductBarcode(product.id, code);
      let updatedProduct: ProductData = localUpdated || { ...product, barcode: code };

      // 2. If online, sync barcode association to backend API catalog
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (isOnline) {
        const updatedRes = await productsApi.updateProduct(product.id, {
          barcode: code,
        });
        if (updatedRes?.data) {
          updatedProduct = { ...updatedProduct, ...updatedRes.data, barcode: code };
        }
      }

      toast.success(
        `Linked QR/Barcode "${code}" to "${product.name}"${!isOnline ? ' (saved locally for offline use)' : ''}!`
      );
      playScanSuccess();
      setLinkCodeModal({
        isOpen: false,
        scannedCode: '',
        query: '',
        results: [],
        isSearching: false,
        isLinking: false,
      });
      addToCart(updatedProduct);
      const targetStore = !isAllStores && activeStoreId ? activeStoreId : undefined;
      posLocalDataService.syncCatalogToLocal(targetStore, { force: true }).catch(() => {});
    } catch (err) {
      playScanError();
      toast.error(getErrorMessage(err, 'Failed to link QR/barcode to medicine'));
      setLinkCodeModal((prev) => ({ ...prev, isLinking: false }));
    }
  };

  const handleOpenPackSizeModal = (idx: number, name: string, currentSize: number) => {
    setPackSizeModal({
      isOpen: true,
      itemIndex: idx,
      productName: name,
      packSize: String(currentSize > 1 ? currentSize : 100),
    });
  };

  const handleSavePackSize = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isOwner && !isManager && !canManageInventory) {
      toast.error('Manager approval required to change pack size.');
      setPackSizeModal((prev) => ({ ...prev, isOpen: false }));
      return;
    }
    const parsed = parseInt(packSizeModal.packSize, 10);
    if (!isNaN(parsed) && parsed > 0 && packSizeModal.itemIndex >= 0) {
      updatePackSize(packSizeModal.itemIndex, parsed);
    } else {
      toast.error('Please enter a valid pack size (e.g. 10 or 100).');
    }
    setPackSizeModal((prev) => ({ ...prev, isOpen: false }));
  };

  const checkPendingOfflineSales = useCallback(async () => {
    try {
      const status = await posLocalDataService.getStatus();
      setPendingOfflineCount(status.pendingSalesCount + status.conflictSalesCount);
      return status;
    } catch (err) {
      console.error('Failed to check pending offline sales count:', err);
      return null;
    }
  }, []);

  const triggerAutoSync = useCallback(async () => {
    if (isSyncingRef.current) return;
    try {
      isSyncingRef.current = true;
      const status = await posLocalDataService.getStatus();
      if (status.pendingSalesCount === 0) {
        setPendingOfflineCount(status.conflictSalesCount);
        return;
      }

      setIsOnline(true);
      const res = await posLocalDataService.syncPendingSales();
      if (res.successCount > 0) {
        toast.success(`Auto-synced ${res.successCount} offline transaction(s)!`);
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
        queryClient.invalidateQueries({ queryKey: ['sales'] });
        queryClient.invalidateQueries({ queryKey: ['reports'] });
      }
      if (res.conflictCount > 0) {
        toast.warning(`${res.conflictCount} sale(s) have inventory conflicts.`);
      }
      await checkPendingOfflineSales();
    } catch (err) {
      console.warn('Auto-sync deferred; backend server unreachable:', err);
    } finally {
      isSyncingRef.current = false;
    }
  }, [checkPendingOfflineSales, queryClient]);

  // Background opportunistic sync heartbeat: checks every 10 seconds while pending sales exist
  useEffect(() => {
    if (pendingOfflineCount === 0) return;
    const interval = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void triggerAutoSync();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [pendingOfflineCount, triggerAutoSync]);

  // Background catalog cache sync on mount or branch change (gated on isStoreReady to prevent double-fire)
  useEffect(() => {
    if (!isStoreReady) return;
    if (typeof window !== 'undefined' && navigator.onLine) {
      const targetStore = !isAllStores && activeStoreId ? activeStoreId : undefined;
      posLocalDataService.syncCatalogToLocal(targetStore).catch((err) => {
        console.warn('Initial offline catalog sync failed:', err);
      });
    }
  }, [activeStoreId, isAllStores, isStoreReady]);

  // Read prescription or customer parameters from URL (e.g. from Prescriptions Manager)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rxId = params.get('prescriptionId') || params.get('rxId');
      const custName = params.get('customerName');
      const custPhone = params.get('customerPhone');
      const docName = params.get('doctorName') || params.get('dr');

      if (custName) {
        setCustomerName(custName);
        if (!rxId) toast.info(`Loaded patient "${custName}" for POS billing.`);
      }
      if (custPhone) setCustomerPhone(custPhone);
      if (docName) {
        setDoctorName(docName);
        setIsSelfDoctor(docName.toLowerCase() === 'self');
      }

      if (rxId) {
        const initialCartLen = stateRef.current.cart.length;
        prescriptionsApi
          .getPrescriptionById(rxId)
          .then(async (res) => {
            if (res && res.data) {
              const rx: PrescriptionData = res.data;
              const transactionChanged = stateRef.current.cart.length !== initialCartLen;
              if (transactionChanged) {
                const confirmed = window.confirm(
                  `Replace current POS cart and customer details with Prescription ${rx.prescriptionNumber}?`,
                );
                if (!confirmed) return;
              }

              setLoadedPrescription(rx);
              setFailedPrescriptionDispense(null);
              if (rx.patientName) setCustomerName(rx.patientName);
              if (rx.patientPhone) setCustomerPhone(rx.patientPhone);
              if (rx.doctorName) {
                setDoctorName(rx.doctorName);
                setIsSelfDoctor(false);
              }

              // Pre-populate items in cart (subtracting already dispensed units)
              if (rx.items && rx.items.length > 0) {
                const newCartItems: CartItem[] = [];
                for (const it of rx.items) {
                  if (it.product) {
                    const qtyOutstanding = Math.max(
                      0,
                      (it.quantityPrescribed || 1) - (it.quantityDispensed ?? 0),
                    );
                    if (qtyOutstanding === 0) continue;

                    const prod = it.product as ProductData;
                    const boxPrice = prod.latestSellPrice ?? 0;
                    const singleUnitPrice = getSingleUnitPrice(prod);
                    const defaultTaxRate = resolveEffectiveTaxRateRef.current(prod.taxCode);

                    newCartItems.push({
                      product: prod,
                      quantity: qtyOutstanding,
                      unitType: 'UNIT',
                      unitPrice: singleUnitPrice > 0 ? singleUnitPrice : boxPrice,
                      discount: 0,
                      discountType: 'FLAT',
                      taxRatePercent: defaultTaxRate,
                      prescriptionItemId: it.id,
                    });
                  }
                }
                if (newCartItems.length > 0) {
                  setCart(newCartItems);
                  toast.success(
                    `Prescription ${rx.prescriptionNumber} loaded: ${newCartItems.length} prescribed items added to cart.`,
                    { duration: 4000 }
                  );
                }
              }
            }
          })
          .catch((err) => {
            console.error('Failed to load prescription for POS billing:', err);
          });
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      checkPendingOfflineSales().then((st) => {
        if (st && st.pendingSalesCount > 0 && navigator.onLine) {
          void triggerAutoSync();
        }
      });

      const handleOnline = async () => {
        setIsOnline(true);
        toast.success('Internet reconnected! Syncing offline sales queue...');
        await triggerAutoSync();
      };

      const handleOffline = () => {
        setIsOnline(false);
        toast.warning('Internet connection lost. Switched to Local-First Offline POS Mode.', { duration: 4000 });
      };

      const handleFocus = () => {
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          void triggerAutoSync();
        }
      };

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('dispenco:network-offline', handleOffline);
      window.addEventListener('focus', handleFocus);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('dispenco:network-offline', handleOffline);
        window.removeEventListener('focus', handleFocus);
      };
    }
  }, [checkPendingOfflineSales, triggerAutoSync]);

  // Live Customer Search for POS & Outside Click Handler
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (customerSearchRef.current && !customerSearchRef.current.contains(event.target as Node)) {
        setIsCustomerDropdownOpen(false);
      }
      if (productSearchContainerRef.current && !productSearchContainerRef.current.contains(event.target as Node)) {
        setSearchResults([]);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const term = customerSearchQuery.trim();
    if (!term) {
      setCustomerSearchResults([]);
      setIsCustomerSearching(false);
      return;
    }

    let isCancelled = false;
    let cloudFinished = false;
    let hadLocalMatches = false;

    // Reset previous search results on new search query
    setCustomerSearchResults([]);

    // 1. Debounced local IndexedDB query (100ms) - avoids full-table Dexie filter scan on every intermediate keystroke
    const localTimer = setTimeout(() => {
      posLocalDataService
        .searchLocalCustomers(term)
        .then((localMatches) => {
          if (!isCancelled && !cloudFinished) {
            if (localMatches.length > 0) {
              hadLocalMatches = true;
              const mapped: CustomerItem[] = localMatches.map((c) => ({
                id: c.id,
                name: c.name,
                phone: c.phone || undefined,
                creditBalance: c.creditBalance ?? 0,
                createdAt: '',
              }));
              setCustomerSearchResults(mapped);
              setIsCustomerDropdownOpen(true);
            } else {
              setCustomerSearchResults([]);
            }
          }
        })
        .catch(() => {});
    }, 100);

    // 2. Debounced background cloud search (200ms) to ensure up-to-date khata balances and new cloud customers
    const timer = setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      setIsCustomerSearching(true);
      try {
        const results = await customersApi.searchCustomers(term);
        if (!isCancelled) {
          const cloudItems = (results || []) as CustomerItem[];
          if (cloudItems.length > 0) {
            cloudFinished = true;
            setCustomerSearchResults(cloudItems);
            setIsCustomerDropdownOpen(true);
            // Asynchronously persist fetched customers to IndexedDB for future instant queries
            for (const c of cloudItems) {
              void posLocalDataService.saveLocalCustomer(c);
            }
          } else if (!hadLocalMatches) {
            setCustomerSearchResults([]);
          }
        }
      } catch (err) {
        console.error('Customer cloud search error:', err);
      } finally {
        if (!isCancelled) {
          setIsCustomerSearching(false);
        }
      }
    }, 200);

    return () => {
      isCancelled = true;
      clearTimeout(localTimer);
      clearTimeout(timer);
    };
  }, [customerSearchQuery]);

  // Recent Sales History State
  const [isRecentSalesOpen, setIsRecentSalesOpen] = useState(false);
  const [recentSales, setRecentSales] = useState<SaleResponse[]>([]);
  const [isLoadingRecentSales, setIsLoadingRecentSales] = useState(false);

  const fetchRecentSales = async () => {
    setIsLoadingRecentSales(true);
    try {
      const res = await salesApi.getRecentSales(25, !isAllStores && activeStoreId ? activeStoreId : undefined);
      setRecentSales(res?.data || res?.sales || []);
    } catch (err) {
      console.error('Failed to fetch recent sales:', err);
      toast.error('Failed to load recent sales history');
    } finally {
      setIsLoadingRecentSales(false);
    }
  };

  const handleOpenRecentSales = () => {
    setIsRecentSalesOpen(true);
    fetchRecentSales();
  };

  // Search Input Ref for keyboard focusing
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Focus search input on mount and after actions
  const focusSearchInput = () => {
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
  };

  const clearSearch = (shouldFocus = false) => {
    setSearchQuery('');
    setSearchResults([]);
    setSelectedResultIndex(0);
    if (shouldFocus === true) {
      focusSearchInput();
    } else {
      searchInputRef.current?.blur();
    }
  };

  const [topSellers, setTopSellers] = useState<ProductData[]>([]);

  // Load top seller products for quick-add speed dial bar (gated on isStoreReady to prevent double-fire)
  useEffect(() => {
    if (!isStoreReady) return;
    const loadTopSellers = async () => {
      try {
        const res = await productsApi.getProducts({
          limit: 50,
          storeId: (!isAllStores && activeStoreId) ? activeStoreId : undefined,
        });
        const items: ProductData[] = res?.data || [];
        const priorityItems = items.filter((p) =>
          Boolean((p.attributes as Record<string, unknown>)?.isPriority)
        );
        setTopSellers(priorityItems);
      } catch (err) {
        console.error('Failed to load top seller quick-add products:', err);
      }
    };
    loadTopSellers();
  }, [activeStoreId, isAllStores, isStoreReady]);

  useEffect(() => {
    focusSearchInput();
  }, []);

  // Reset selected search index when search results change
  useEffect(() => {
    setSelectedResultIndex(0);
  }, [searchResults]);

  // Scroll selected search result into view within the dropdown container only
  useEffect(() => {
    const container = searchResultsContainerRef.current;
    if (searchResults.length > 0 && container) {
      const activeEl = container.querySelector<HTMLElement>(
        `[data-result-index="${selectedResultIndex}"]`
      );
      if (activeEl) {
        const containerRect = container.getBoundingClientRect();
        const itemRect = activeEl.getBoundingClientRect();
        if (itemRect.top < containerRect.top) {
          container.scrollTop -= containerRect.top - itemRect.top;
        } else if (itemRect.bottom > containerRect.bottom) {
          container.scrollTop += itemRect.bottom - containerRect.bottom;
        }
      }
    }
  }, [selectedResultIndex, searchResults]);

  // Centralized hard dispensing guard: blocks adding medicine when all remaining stock is expired
  const checkDispenseBlocked = (product: ProductData): boolean => {
    if (getTotalSellableUnits(product) > 0) return false;

    const expired = getExpiredStock(product);
    const expiry = getProductExpiryStatus(product.nearestExpiryDate);
    if (expired > 0 || expiry?.isExpired) {
      playScanError();
      toast.error(
        `"${product.name}" has only expired stock${expiry?.formattedDate ? ` (${expiry.formattedDate})` : ''}. Cannot dispense expired medicine.`
      );
      return true;
    }
    return false;
  };

  // Search input keyboard navigation (ArrowUp, ArrowDown, Enter, Esc)
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      clearSearch(false);
      return;
    }

    if (searchResults.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedResultIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedResultIndex((prev) => (prev > 0 ? prev - 1 : searchResults.length - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = searchResults[selectedResultIndex] || searchResults[0];
        if (selected) {
          if (checkDispenseBlocked(selected)) return;
          if (getTotalSellableUnits(selected) <= 0) {
            playScanError();
            toast.warning(`Cannot add "${selected.name}" — Out of stock.`);
            return;
          }
          addToCart(selected);
          clearSearch(true);
        }
      }
    }
  };

  const isAnyModalOpen = Boolean(
    isReceiptOpen ||
    isRecentSalesOpen ||
    isOfflineModalOpen ||
    isAddCustomerModalOpen ||
    packSizeModal.isOpen ||
    linkCodeModal.isOpen
  );

  // Keep a stable ref to latest POS state & checkout handler to avoid stale closures in global key listener
  const handleCheckoutRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const stateRef = useRef({
    cart,
    isSubmitting,
    isAnyModalOpen,
    paymentMethod,
    selectedCustomer,
    hasControlledMedicine,
    doctorName,
    searchResults,
    searchQuery,
  });

  useEffect(() => {
    stateRef.current = {
      cart,
      isSubmitting,
      isAnyModalOpen,
      paymentMethod,
      selectedCustomer,
      hasControlledMedicine,
      doctorName,
      searchResults,
      searchQuery,
    };
  });

  // Global Keyboard Shortcuts (F2: Search, F4: Payment Mode, F8: Cash Tendered, F9: Checkout, Esc: Clear)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const state = stateRef.current;
      // Isolate shortcuts: do not intercept keys if any modal dialog is open
      if (state.isAnyModalOpen) return;

      if (e.key === 'F2') {
        e.preventDefault();
        focusSearchInput();
      } else if (e.key === 'F4') {
        e.preventDefault();
        // Cycle safely between immediate payment methods (CASH <-> DIGITAL)
        // CREDIT (Khata) requires explicit cashier selection to prevent accidental credit booking
        setPaymentMethod((prev) => (prev === 'CASH' ? 'DIGITAL' : 'CASH'));
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (state.paymentMethod !== 'CASH') setPaymentMethod('CASH');
        setTimeout(() => cashInputRef.current?.focus(), 60);
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (!state.isSubmitting) {
          void handleCheckoutRef.current();
        }
      } else if (e.key === 'Escape') {
        if (state.searchResults.length > 0 || state.searchQuery) {
          e.preventDefault();
          clearSearch(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Live product search effect with instantaneous local-first read (<5ms)
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const term = searchQuery.trim();
    let isCancelled = false;

    // 1. Debounced local IndexedDB query (100ms) - avoids full-table Dexie filter scan on every intermediate keystroke
    const localTimer = setTimeout(() => {
      posLocalDataService
        .searchLocalProducts(term)
        .then((localMatches) => {
          if (!isCancelled && localMatches.length > 0) {
            setSearchResults(localMatches);
            setSelectedResultIndex(0);
          }
        })
        .catch(() => {});
    }, 100);

    // 2. Debounced remote network search for freshest stock & cloud inventory
    const timer = setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      setIsSearching(true);
      try {
        const res = await productsApi.getProducts({
          search: term,
          storeId: !isAllStores && activeStoreId ? activeStoreId : undefined,
        });
        const items: ProductData[] = res?.data || [];
        if (!isCancelled && items.length > 0) {
          setSearchResults(items);
          setSelectedResultIndex(0);
        }
      } catch (err) {
        console.error('Search products network error:', err);
      } finally {
        if (!isCancelled) setIsSearching(false);
      }
    }, 200);

    return () => {
      isCancelled = true;
      clearTimeout(localTimer);
      clearTimeout(timer);
    };
  }, [searchQuery, activeStoreId, isAllStores]);

  // Handle adding product to cart (defaults to UNIT when packSize > 1, otherwise full package unit)
  const addToCart = (product: ProductData, initialUnitType?: 'BOX' | 'UNIT') => {
    if (checkDispenseBlocked(product)) return;

    const packSize = getPackSize(product);
    const resolvedUnitType: 'BOX' | 'UNIT' = initialUnitType ?? (packSize > 1 ? 'UNIT' : 'BOX');
    const boxPrice = product.latestSellPrice ?? 0;
    const singleUnitPrice = getSingleUnitPrice(product);
    const defaultPrice = resolvedUnitType === 'UNIT' ? singleUnitPrice : boxPrice;
    const defaultTaxRate = resolveEffectiveTaxRate(product.taxCode);

    const existingIndex = cart.findIndex(
      (item) => item.product.id === product.id && item.unitType === resolvedUnitType
    );

    const { maxAllowed, totalAvailableUnits, committedUnits } = getMaxAllowedQuantity(
      cart,
      product,
      resolvedUnitType,
      existingIndex
    );

    if (maxAllowed <= 0) {
      playScanError();
      if (committedUnits > 0) {
        toast.warning(
          `Cannot add more "${product.name}" (${resolvedUnitType === 'UNIT' ? 'Tablet/Unit' : (product.unit || 'Box')}) — All available stock (${totalAvailableUnits} units) is already in the cart.`
        );
      } else {
        toast.warning(`Cannot add "${product.name}" — Out of stock (0 available).`);
      }
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.product.id === product.id && item.unitType === resolvedUnitType
      );
      if (idx > -1) {
        const currentQty = prev[idx].quantity;

        if (currentQty + 1 > maxAllowed) {
          playScanError();
          toast.warning(
            `Maximum available stock reached for ${product.name} (${maxAllowed} ${
              resolvedUnitType === 'UNIT' ? 'tablet/unit' : product.unit
            }s)`
          );
          return prev;
        }

        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: currentQty + 1,
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            product,
            quantity: 1,
            unitType: resolvedUnitType,
            unitPrice: defaultPrice,
            discount: 0,
            discountType: 'FLAT',
            taxRatePercent: defaultTaxRate,
          },
        ];
      }
    });

    playScanSuccess();
    setSearchQuery('');
    setSearchResults([]);
    const unitLabel = resolvedUnitType === 'UNIT' ? 'Single Tablet/Unit' : (product.unit || 'Full Box');
    toast.success(
      `Added "${product.name}" (${unitLabel}) to cart`,
      { duration: 1500 }
    );
    focusSearchInput();
  };

  // Dropdown live quantity increment / decrement handlers
  const handleDropdownIncrement = (product: ProductData, unitType: 'BOX' | 'UNIT') => {
    if (checkDispenseBlocked(product)) return;

    const packSize = getPackSize(product);
    const boxPrice = product.latestSellPrice ?? 0;
    const singleUnitPrice = getSingleUnitPrice(product);
    const defaultPrice = unitType === 'UNIT' ? singleUnitPrice : boxPrice;
    const defaultTaxRate = resolveEffectiveTaxRate(product.taxCode);

    const existingIndex = cart.findIndex(
      (item) => item.product.id === product.id && item.unitType === unitType
    );

    const { maxAllowed, totalAvailableUnits, committedUnits } = getMaxAllowedQuantity(
      cart,
      product,
      unitType,
      existingIndex
    );

    if (maxAllowed <= 0) {
      if (committedUnits > 0) {
        toast.warning(
          `Cannot add more ${product.name} (${unitType === 'UNIT' ? 'Unit' : 'Box'}) — All available stock (${totalAvailableUnits} units) is already in the cart.`
        );
      } else {
        toast.warning(`Cannot add "${product.name}" — Out of stock (0 available).`);
      }
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.product.id === product.id && item.unitType === unitType
      );
      if (idx > -1) {
        const currentQty = prev[idx].quantity;

        if (currentQty + 1 > maxAllowed) {
          toast.warning(
            `Max stock reached for ${product.name} (${maxAllowed} ${unitType === 'UNIT' ? 'tablet/unit' : product.unit}s)`
          );
          return prev;
        }

        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: currentQty + 1,
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            product,
            quantity: 1,
            unitType,
            unitPrice: defaultPrice,
            discount: 0,
            discountType: 'FLAT',
            taxRatePercent: defaultTaxRate,
          },
        ];
      }
    });
  };

  const handleDropdownDecrement = (product: ProductData, unitType: 'BOX' | 'UNIT') => {
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.product.id === product.id && item.unitType === unitType
      );
      if (existingIndex === -1) return prev;

      const currentQty = prev[existingIndex].quantity;
      if (currentQty <= 1) {
        return prev.filter((_, idx) => idx !== existingIndex);
      }

      const updated = [...prev];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: currentQty - 1,
      };
      return updated;
    });
  };

  const handleDropdownSetQuantity = (product: ProductData, unitType: 'BOX' | 'UNIT', newQty: number) => {
    if (isNaN(newQty) || newQty <= 0) {
      setCart((prev) => prev.filter((item) => !(item.product.id === product.id && item.unitType === unitType)));
      return;
    }

    if (checkDispenseBlocked(product)) return;

    const packSize = getPackSize(product);
    const boxPrice = product.latestSellPrice ?? 0;
    const singleUnitPrice = getSingleUnitPrice(product);
    const defaultPrice = unitType === 'UNIT' ? singleUnitPrice : boxPrice;
    const defaultTaxRate = resolveEffectiveTaxRate(product.taxCode);

    const existingIndex = cart.findIndex(
      (item) => item.product.id === product.id && item.unitType === unitType
    );

    const { maxAllowed, committedUnits } = getMaxAllowedQuantity(
      cart,
      product,
      unitType,
      existingIndex
    );

    if (maxAllowed <= 0) {
      if (committedUnits > 0) {
        toast.warning(
          `Cannot allocate ${product.name} (${unitType === 'UNIT' ? 'Unit' : 'Box'}) — All available stock is already in the cart.`
        );
      } else {
        toast.warning(`"${product.name}" is out of stock.`);
      }
      setCart((prev) => prev.filter((item) => !(item.product.id === product.id && item.unitType === unitType)));
      return;
    }

    const clampedQty = Math.min(newQty, maxAllowed);

    if (newQty > maxAllowed) {
      toast.warning(
        `Max available stock is ${maxAllowed} ${unitType === 'UNIT' ? 'tablet/unit' : product.unit}s`
      );
    }

    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.product.id === product.id && item.unitType === unitType
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: clampedQty,
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            product,
            quantity: clampedQty,
            unitType,
            unitPrice: defaultPrice,
            discount: 0,
            discountType: 'FLAT',
            taxRatePercent: defaultTaxRate,
          },
        ];
      }
    });
  };

  // Toggle cart line item unit type (Box vs Single Unit)
  const toggleUnitType = (index: number, targetUnitType: 'BOX' | 'UNIT') => {
    setCart((prev) => {
      const item = prev[index];
      if (!item || item.unitType === targetUnitType) return prev;

      const packSize = getPackSize(item.product);
      const boxPrice = item.product.latestSellPrice ?? 0;
      const singleUnitPrice = getSingleUnitPrice(item.product);

      const existingTargetIdx = prev.findIndex(
        (it, idx) => idx !== index && it.product.id === item.product.id && it.unitType === targetUnitType
      );

      let requestedTargetQty: number;
      if (targetUnitType === 'UNIT') {
        requestedTargetQty = item.quantity * packSize;
      } else {
        requestedTargetQty = Math.max(1, Math.floor(item.quantity / packSize));
      }

      const { maxAllowed } = getMaxAllowedQuantity(
        prev,
        item.product,
        targetUnitType,
        existingTargetIdx > -1 ? undefined : index
      );

      if (existingTargetIdx > -1) {
        const existingItem = prev[existingTargetIdx];
        const combinedQty = Math.min(existingItem.quantity + requestedTargetQty, existingItem.quantity + maxAllowed);
        const updated = prev.filter((_, idx) => idx !== index);
        const adjustedTargetIdx = existingTargetIdx > index ? existingTargetIdx - 1 : existingTargetIdx;
        updated[adjustedTargetIdx] = {
          ...existingItem,
          quantity: Math.max(1, combinedQty),
        };
        toast.info(
          `Merged into ${targetUnitType === 'UNIT' ? 'Single Tablets' : 'Boxes'} (Total: ${Math.max(1, combinedQty)})`
        );
        return updated;
      } else {
        const updated = [...prev];
        const clampedQty = Math.max(1, Math.min(requestedTargetQty, maxAllowed));
        updated[index] = {
          ...item,
          unitType: targetUnitType,
          unitPrice: targetUnitType === 'UNIT' ? singleUnitPrice : boxPrice,
          quantity: clampedQty,
        };
        toast.info(
          `Switched ${item.product.name} to ${
            targetUnitType === 'UNIT'
              ? `Single Tablet/Unit (${singleUnitPrice.toFixed(2)} ${currency}/unit)`
              : `Full Box (${boxPrice.toFixed(0)} ${currency}/box)`
          }`
        );
        return updated;
      }
    });
  };

  // Dynamically update pack size (units per box) for a product directly from cart
  const updatePackSize = async (index: number, newPackSize: number) => {
    if (newPackSize <= 0) return;
    const item = cart[index];
    if (!item) return;

    if (!isOwner && !isManager && !canManageInventory) {
      toast.error('Manager approval required to change pack size.');
      return;
    }

    const existingAttrs = (item.product.attributes || {}) as Record<string, unknown>;
    const updatedAttrs = { ...existingAttrs, packSize: newPackSize };
    const boxPrice = item.product.latestSellPrice ?? 0;
    const newSingleUnitPrice = Number((boxPrice / newPackSize).toFixed(2));

    setCart((prev) => {
      const updated = [...prev];
      const cur = updated[index];
      if (!cur) return prev;
      updated[index] = {
        ...cur,
        product: {
          ...cur.product,
          attributes: updatedAttrs,
        },
        unitPrice: cur.unitType === 'UNIT' ? newSingleUnitPrice : cur.unitPrice,
      };
      return updated;
    });

    try {
      await productsApi.updateProduct(item.product.id, {
        attributes: updatedAttrs,
      });
      toast.success(
        `Updated ${item.product.name} to ${newPackSize} units/box (${newSingleUnitPrice.toFixed(2)} ${currency}/unit)`
      );
    } catch {
      toast.info(`Updated pack size to ${newPackSize} units/box locally`);
    }
  };

  // Handle QR code, 2D DataMatrix, or 1D barcode scan with local-first lookup & 1-click linking
  const handleBarcodeScan = async (scannedCode: string, parsedData?: Gs1ParsedMedicineData) => {
    const code = scannedCode.trim();
    if (!code) return;

    try {
      // 1. Check local IndexedDB first for instant (<1ms) offline barcode/QR scan
      const localProduct = await posLocalDataService.getLocalProductByBarcode(code);
      if (localProduct) {
        addToCart(localProduct);
        setSearchQuery('');
        focusSearchInput();
        return;
      }

      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

      // 2. Fallback to online API lookup if online
      if (isOnline) {
        try {
          const res = await productsApi.lookupByBarcode(
            code,
            !isAllStores && activeStoreId ? activeStoreId : undefined,
          );
          if (res?.product) {
            addToCart(res.product);
            setSearchQuery('');
            focusSearchInput();
            return;
          }
        } catch {
          // Not found by exact barcode online
        }
      }

      // 3. If QR code contains medicine name/text, check catalog search (online or local)
      if (/[a-zA-Z]{3,}/.test(code) && !/^https?:/i.test(code)) {
        let matchedItems: ProductData[] = [];
        if (isOnline) {
          try {
            const searchRes = await productsApi.getProducts({
              search: code,
              storeId: !isAllStores && activeStoreId ? activeStoreId : undefined,
              limit: 5,
            });
            matchedItems = searchRes?.data || [];
          } catch {
            // Online search error; will fallback to local search
          }
        }
        if (matchedItems.length === 0) {
          matchedItems = await posLocalDataService.searchLocalProducts(code);
        }
        if (matchedItems.length === 1) {
          addToCart(matchedItems[0]);
          setSearchQuery('');
          focusSearchInput();
          return;
        }
      }

      // 4. Unregistered QR / Barcode: Play error alert & open Link or Create Medicine modal
      playScanError();

      const seedQuery =
        parsedData?.gtin ||
        (/[a-zA-Z]{3,}/.test(code) && !/^https?:/i.test(code) ? code : '');

      setLinkCodeModal({
        isOpen: true,
        scannedCode: code,
        parsedData,
        query: seedQuery,
        results: [],
        isSearching: false,
        isLinking: false,
      });

      if (!isOnline) {
        toast.info(
          `QR/Barcode "${code}" not registered. Match with a cached medicine to link for offline billing.`
        );
      }
    } finally {
      setSearchQuery('');
    }
  };

  // Cart actions
  const updateQuantity = (index: number, newQty: number) => {
    if (newQty <= 0) {
      removeFromCart(index);
      return;
    }
    setCart((prev) => {
      const updated = [...prev];
      const item = updated[index];
      if (!item) return prev;

      const { maxAllowed, totalAvailableUnits, committedUnits } = getMaxAllowedQuantity(
        prev,
        item.product,
        item.unitType,
        index
      );

      if (maxAllowed <= 0) {
        toast.warning(
          `"${item.product.name}" has no additional stock available (${committedUnits}/${totalAvailableUnits} units allocated).`
        );
        return prev;
      }

      if (newQty > maxAllowed) {
        toast.warning(
          `Cannot exceed available stock of ${maxAllowed} ${item.unitType === 'UNIT' ? 'tablet/unit' : item.product.unit}(s)`
        );
        updated[index].quantity = maxAllowed;
      } else {
        updated[index].quantity = newQty;
      }
      return updated;
    });
  };

  const updateUnitPrice = (index: number, newPrice: number) => {
    const item = cart[index];
    if (!item) return;

    if (newPrice <= 0) {
      toast.error('Price must be greater than 0. Use discount for free items.');
      return;
    }

    const packSize = getPackSize(item.product);
    const unitCostPrice =
      item.unitType === 'BOX'
        ? (item.product.latestCostPrice ?? 0)
        : packSize > 0
          ? (item.product.latestCostPrice ?? 0) / packSize
          : (item.product.latestCostPrice ?? 0);

    if (unitCostPrice > 0 && newPrice < unitCostPrice) {
      if (!isOwner && !isManager && !canManageInventory) {
        toast.error(
          `Manager approval needed to sell ${item.product.name} below cost (${formatCurrency(unitCostPrice)}).`
        );
        return;
      }
      toast.warning(
        `Selling below cost price (${formatCurrency(unitCostPrice)}).`
      );
    }

    setCart((prev) => {
      const updated = [...prev];
      if (!updated[index]) return prev;
      updated[index] = {
        ...updated[index],
        unitPrice: Math.max(0.01, Number(newPrice.toFixed(2))),
      };
      return updated;
    });
  };

  const updateItemDiscount = (index: number, val: number, type?: 'FLAT' | 'PERCENT') => {
    setCart((prev) => {
      const updated = [...prev];
      const item = updated[index];
      if (!item) return prev;

      const targetType = type || item.discountType;
      const lineSubtotal = item.unitPrice * item.quantity;
      let clampedVal = Math.max(0, val);

      if (targetType === 'PERCENT') {
        clampedVal = Math.min(100, clampedVal);
      } else {
        clampedVal = Math.min(lineSubtotal, clampedVal);
      }

      updated[index] = {
        ...item,
        discount: clampedVal,
        discountType: targetType,
      };
      return updated;
    });
  };

  const removeFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
    toast.info('Item removed from cart');
    focusSearchInput();
  };

  const clearCart = () => {
    setCart([]);
    setLoadedPrescription(null);
    setFailedPrescriptionDispense(null);
    setCustomerName('');
    setCustomerPhone('');
    setCashTendered('');
    setOverallDiscount(0);
    clearSearch(false);
    toast.info('Cart cleared');
  };

  // Calculations: strictly sequential discount calculation & proportional tax adjustment
  const totals = useMemo(() => {
    let subtotal = 0;
    let itemDiscounts = 0;
    let unadjustedTaxTotal = 0;

    cart.forEach((item) => {
      const lineSubtotal = item.unitPrice * item.quantity;
      let lineDiscount = 0;

      if (item.discount > 0) {
        if (item.discountType === 'PERCENT') {
          const clampedPercent = Math.min(100, Math.max(0, item.discount));
          lineDiscount = (lineSubtotal * clampedPercent) / 100;
        } else {
          lineDiscount = Math.min(lineSubtotal, item.discount);
        }
      }

      const taxableAmount = Math.max(0, lineSubtotal - lineDiscount);
      const lineTax = (taxableAmount * (item.taxRatePercent || 0)) / 100;

      subtotal += lineSubtotal;
      itemDiscounts += lineDiscount;
      unadjustedTaxTotal += lineTax;
    });

    // Order-level discount strictly applies to remaining post-item-discount balance
    const remainingSubtotal = Math.max(0, subtotal - itemDiscounts);
    let overallDiscAmount = 0;

    if (overallDiscount > 0 && remainingSubtotal > 0) {
      if (overallDiscountType === 'PERCENT') {
        const clampedPercent = Math.min(100, Math.max(0, overallDiscount));
        overallDiscAmount = (remainingSubtotal * clampedPercent) / 100;
      } else {
        overallDiscAmount = Math.min(remainingSubtotal, overallDiscount);
      }
    }

    // Proportionally scale tax when order-level discount is applied
    const taxAdjustmentRatio = remainingSubtotal > 0 ? Math.max(0, 1 - overallDiscAmount / remainingSubtotal) : 0;
    const taxTotal = Math.round(unadjustedTaxTotal * taxAdjustmentRatio * 100) / 100;

    const totalDiscount = itemDiscounts + overallDiscAmount;
    const grandTotal = Math.max(0, subtotal - totalDiscount + taxTotal);

    return {
      subtotal,
      itemDiscounts,
      overallDiscAmount,
      totalDiscount,
      taxTotal,
      grandTotal,
    };
  }, [cart, overallDiscount, overallDiscountType]);

  const tenderedNum = Number(cashTendered) || 0;
  const changeDue = Math.max(0, tenderedNum - totals.grandTotal);

  // Automatically select Doctor prescriber mode when a controlled medicine is added to the cart
  useEffect(() => {
    if (hasControlledMedicine && isSelfDoctor) {
      setIsSelfDoctor(false);
      if (doctorName === 'Self' || !doctorName) {
        setDoctorName('Dr. ');
      }
    }
  }, [hasControlledMedicine, isSelfDoctor, doctorName]);

  // Handle Checkout submission
  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('Cart is empty. Add a medicine first.');
      return;
    }

    if (paymentMethod === 'CASH' && cashTendered && tenderedNum < totals.grandTotal) {
      toast.error(`Cash received is less than total bill (${formatCurrency(totals.grandTotal)}).`);
      return;
    }

    if (stores.length === 0) {
      toast.error('No store branch found. Please add one in settings.');
      return;
    }

    if (isAllStores) {
      toast.error('Please select a specific store branch from the header.');
      return;
    }

    const currentBranchId = activeStoreId || stores[0]?.id;
    if (!currentBranchId) {
      toast.error('Please select a store branch to process sales.');
      return;
    }

    if (!isTaxRatesReady) {
      if (isTaxRatesError) {
        toast.error('Branch tax rates could not be loaded. Retrying now — please try checkout again once loaded.');
        void refetchTaxRates();
      } else {
        toast.info('Loading branch tax rates… please complete checkout again in a moment.');
      }
      return;
    }

    if (paymentMethod === 'CREDIT' && !selectedCustomer) {
      toast.error('Please select a customer for Khata credit.');
      return;
    }

    if (hasControlledMedicine && !isValidDoctorName(doctorName)) {
      toast.error("Please enter doctor's name for Rx controlled medicine.");
      setTimeout(() => doctorInputRef.current?.focus(), 60);
      return;
    }

    const zeroPriceItem = cart.find((i) => i.unitPrice <= 0);
    if (zeroPriceItem) {
      toast.error(`"${zeroPriceItem.product.name}" price cannot be 0. Use discount instead.`);
      return;
    }

    if (!selectedCustomer && customerPhone.trim()) {
      const cleanPhone = customerPhone.replace(/[\s\-\(\)\+]/g, '');
      if (!/^\d{7,15}$/.test(cleanPhone)) {
        toast.error('Enter a valid phone number (7–15 digits) or leave blank.');
        return;
      }
    }

    setIsSubmitting(true);
    const clientTxId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `tx-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const prescriptionDispenseItems = loadedPrescription
      ? loadedPrescription.items.map((rxItem) => {
          const matchingCartLines = cart.filter((cartLine) =>
            cartLine.prescriptionItemId
              ? cartLine.prescriptionItemId === rxItem.id
              : cartLine.product.id === rxItem.productId,
          );
          const soldUnits = matchingCartLines.reduce((sum, cartLine) => {
            const units =
              cartLine.unitType === 'BOX'
                ? cartLine.quantity * getPackSize(cartLine.product)
                : cartLine.quantity;
            return sum + units;
          }, 0);
          return {
            itemId: rxItem.id,
            quantityDispensed: soldUnits > 0 ? (rxItem.quantityDispensed ?? 0) + soldUnits : 0,
          };
        })
      : undefined;

    const payload = {
      clientTxId,
      storeId: currentBranchId || undefined,
      customerId: selectedCustomer?.id || undefined,
      customerName: (selectedCustomer ? selectedCustomer.name : customerName.trim()) || undefined,
      customerPhone: (selectedCustomer ? (selectedCustomer.phone || undefined) : customerPhone.trim()) || undefined,
      doctorName: (isSelfDoctor ? 'Self' : doctorName.trim()) || 'Self',
      overallDiscount: overallDiscount > 0 ? overallDiscount : undefined,
      overallDiscountType,
      paymentMethod,
      items: cart.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        unitType: item.unitType,
        unitPrice: item.unitPrice,
        discount: item.discount > 0 ? item.discount : undefined,
        discountType: item.discountType,
      })),
      prescriptionAssociation:
        loadedPrescription && prescriptionDispenseItems
          ? {
              prescriptionId: loadedPrescription.id,
              notes: `Fulfilled at POS Counter (Offline Queue)`,
              items: prescriptionDispenseItems,
            }
          : undefined,
    };

    // If browser is offline, directly save locally to IndexedDB queue with instant local stock decrement
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        const { sale } = await posLocalDataService.recordLocalSale(payload, totals);
        const enrichedSale: SaleResponse = {
          ...sale,
          storeId: currentBranchId,
          cashierName: currentUser?.name || 'Staff',
          user: currentUser ? { id: currentUser.id, name: currentUser.name, email: currentUser.email } : undefined,
        };
        setCompletedSale(enrichedSale);
        setIsReceiptOpen(true);
        setCart([]);
        setLoadedPrescription(null);
        setFailedPrescriptionDispense(null);
        setSelectedCustomer(null);
        setCustomerName('');
        setCustomerPhone('');
        setCashTendered('');
        setOverallDiscount(0);
        setDoctorName('Self');
        setIsSelfDoctor(true);
        checkPendingOfflineSales();
        toast.success(`Offline Sale Saved! Local Receipt #${sale.receiptNumber}`);
      } catch (err) {
        console.error('Offline sale save error:', err);
        toast.error('Failed to store sale in offline IndexedDB database');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Try online API checkout, fallback to local IndexedDB queue with stock decrement if network error
    try {
      const res = await salesApi.createSale(payload);

      if (res?.sale) {
        const enrichedSale: SaleResponse = {
          ...res.sale,
          storeId: res.sale.storeId || currentBranchId,
          cashierName: res.sale.cashierName || res.sale.user?.name || currentUser?.name || 'Staff',
          user: res.sale.user || (currentUser ? { id: currentUser.id, name: currentUser.name, email: currentUser.email } : undefined),
        };
        setCompletedSale(enrichedSale);
        setIsReceiptOpen(true);
        setCart([]);
        setSelectedCustomer(null);
        setCustomerName('');
        setCustomerPhone('');
        setCashTendered('');
        setOverallDiscount(0);
        setDoctorName('Self');
        setIsSelfDoctor(true);
        toast.success(`Sale completed! Receipt #${res.sale.receiptNumber}`);

        // Automatically dispense prescription and link to sale receipt
        if (loadedPrescription && prescriptionDispenseItems) {
          const dispenseNotes = `Fulfilled at POS Counter (Receipt #${res.sale.receiptNumber})`;
          try {
            await prescriptionsApi.dispensePrescription(loadedPrescription.id, {
              saleId: res.sale.id,
              notes: dispenseNotes,
              items: prescriptionDispenseItems,
            });
            setLoadedPrescription(null);
            setFailedPrescriptionDispense(null);
            queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
          } catch (rxErr) {
            console.error('Failed to update prescription status after sale:', rxErr);
            setFailedPrescriptionDispense({
              prescriptionId: loadedPrescription.id,
              prescriptionNumber: loadedPrescription.prescriptionNumber,
              saleId: res.sale.id,
              receiptNumber: res.sale.receiptNumber,
              notes: dispenseNotes,
              items: prescriptionDispenseItems,
            });
            toast.warning(
              `Sale #${res.sale.receiptNumber} succeeded, but Prescription ${loadedPrescription.prescriptionNumber} status update failed. Click "Retry Prescription Sync" in the banner.`,
            );
          }
        }

        // Invalidate TanStack query cache for inventory, sales, and reports
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
        queryClient.invalidateQueries({ queryKey: ['sales'] });
        queryClient.invalidateQueries({ queryKey: ['reports'] });
        if (payload.customerId) {
          queryClient.invalidateQueries({ queryKey: ['customers'] });
        }
      }
    } catch (err: any) {
      console.error('Checkout error:', err);
      const isNetworkError = !err?.response || err.code === 'ERR_NETWORK' || err.message === 'Network Error';

      if (isNetworkError) {
        setIsOnline(false);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('dispenco:network-offline'));
        }
        try {
          const { sale } = await posLocalDataService.recordLocalSale(payload, totals);
          const enrichedSale: SaleResponse = {
            ...sale,
            storeId: currentBranchId,
            cashierName: currentUser?.name || 'Staff',
            user: currentUser ? { id: currentUser.id, name: currentUser.name, email: currentUser.email } : undefined,
          };
          setCompletedSale(enrichedSale);
          setIsReceiptOpen(true);
          setCart([]);
          setLoadedPrescription(null);
          setFailedPrescriptionDispense(null);
          setSelectedCustomer(null);
          setCustomerName('');
          setCustomerPhone('');
          setCashTendered('');
          setOverallDiscount(0);
          setDoctorName('Self');
          setIsSelfDoctor(true);
          checkPendingOfflineSales();
          toast.warning(`Network disconnect. Sale saved locally to IndexedDB! #${sale.receiptNumber}`);
        } catch (saveErr) {
          console.error('Offline fallback save error:', saveErr);
          toast.error('Failed to store sale in offline database');
        }
      } else {
        const errMsg = getErrorMessage(err, 'Failed to complete sale checkout');
        toast.error(errMsg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetryPrescriptionDispense = async () => {
    if (!failedPrescriptionDispense) return;
    setIsRetryingDispense(true);
    try {
      await prescriptionsApi.dispensePrescription(failedPrescriptionDispense.prescriptionId, {
        saleId: failedPrescriptionDispense.saleId,
        notes: failedPrescriptionDispense.notes,
        items: failedPrescriptionDispense.items,
      });
      toast.success(
        `Prescription ${failedPrescriptionDispense.prescriptionNumber} linked to Receipt #${failedPrescriptionDispense.receiptNumber} and marked dispensed!`,
      );
      setFailedPrescriptionDispense(null);
      setLoadedPrescription(null);
      queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to retry prescription dispense sync'));
    } finally {
      setIsRetryingDispense(false);
    }
  };

  useLayoutEffect(() => {
    handleCheckoutRef.current = handleCheckout;
  });

  return (
    <div className="space-y-4 pb-24 lg:pb-12">
      {/* Top Header & Keyboard Shortcut Ribbon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/70">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-2xs">
            <ShoppingCart className="size-4.5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                POS Billing Counter
              </h1>
              <Badge variant="outline" className="text-micro font-medium border-border/80 text-muted-foreground bg-muted/40 px-2 py-0.5 rounded-full">
                {isAllStores ? 'Org Overview' : (activeStore?.name || 'Main Counter')}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Fast keyboard & scanner-driven pharmacy sales counter with local-first offline resilience.
            </p>
          </div>
        </div>

        {/* Quick Keyboard Hints & Recent Sales / Offline Queue */}
        <div className="flex items-center gap-2 text-xs flex-wrap sm:flex-nowrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsOfflineModalOpen(true)}
            className={`h-8.5 text-xs font-medium gap-1.5 border-border/80 rounded-lg shadow-2xs cursor-pointer transition-colors whitespace-nowrap ${
              !isOnline
                ? 'bg-destructive/10 text-destructive border-destructive/30'
                : pendingOfflineCount > 0
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                : 'bg-card text-foreground hover:bg-muted/50'
            }`}
          >
            {!isOnline ? (
              <WifiOff className="size-3.5 text-destructive animate-pulse" />
            ) : (
              <Database className="size-3.5 text-primary" />
            )}
            <span>
              {!isOnline
                ? 'Offline Mode'
                : pendingOfflineCount > 0
                ? `Offline Queue (${pendingOfflineCount})`
                : 'Offline Queue'}
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenRecentSales}
            className="h-8.5 text-xs font-medium gap-1.5 border-border/80 bg-card hover:bg-muted/50 text-foreground rounded-lg shadow-2xs cursor-pointer whitespace-nowrap"
          >
            <History className="size-3.5 text-muted-foreground" />
            <span>Recent Transactions</span>
          </Button>

          {/* Minimalist Keyboard Hint Chips */}
          <div className="hidden xl:flex items-center gap-1.5 pl-2.5 border-l border-border/60 shrink-0">
            <button
              type="button"
              onClick={focusSearchInput}
              className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground px-2 py-0.5 rounded-md hover:bg-muted/50 transition-colors cursor-pointer whitespace-nowrap"
              title="Focus product search (F2)"
            >
              <kbd className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/80 text-[10px] font-mono font-medium text-foreground shadow-2xs">F2</kbd>
              <span className="whitespace-nowrap">Search</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod((prev) => (prev === 'CASH' ? 'DIGITAL' : 'CASH'))}
              className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground px-2 py-0.5 rounded-md hover:bg-muted/50 transition-colors cursor-pointer whitespace-nowrap"
              title="Toggle Payment Mode (F4)"
            >
              <kbd className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/80 text-[10px] font-mono font-medium text-foreground shadow-2xs">F4</kbd>
              <span className="whitespace-nowrap">Pay Mode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (paymentMethod !== 'CASH') setPaymentMethod('CASH');
                setTimeout(() => cashInputRef.current?.focus(), 60);
              }}
              className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground px-2 py-0.5 rounded-md hover:bg-muted/50 transition-colors cursor-pointer whitespace-nowrap"
              title="Tender Cash (F8)"
            >
              <kbd className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/80 text-[10px] font-mono font-medium text-foreground shadow-2xs">F8</kbd>
              <span className="whitespace-nowrap">Cash</span>
            </button>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={cart.length === 0 || isSubmitting}
              className={`inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-md transition-all whitespace-nowrap ${
                cart.length === 0 || isSubmitting
                  ? 'text-muted-foreground hover:text-foreground cursor-not-allowed'
                  : 'text-primary-foreground bg-primary hover:bg-primary/90 font-medium shadow-2xs cursor-pointer'
              }`}
              title={cart.length === 0 ? "Add medicines to cart to complete sale (F9)" : "Complete Sale (F9)"}
            >
              <kbd
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono shadow-2xs ${
                  cart.length === 0 || isSubmitting
                    ? 'bg-muted/60 border border-border/80 text-foreground font-medium'
                    : 'bg-primary-foreground/20 text-primary-foreground font-bold border border-primary-foreground/30'
                }`}
              >
                F9
              </kbd>
              <span
                className={`whitespace-nowrap ${
                  cart.length === 0 || isSubmitting
                    ? 'text-muted-foreground'
                    : 'text-primary-foreground font-semibold'
                }`}
              >
                Complete
              </span>
            </button>
            <button
              type="button"
              onClick={() => clearSearch(false)}
              className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground px-2 py-0.5 rounded-md hover:bg-muted/50 transition-colors cursor-pointer whitespace-nowrap"
              title="Dismiss search (Esc)"
            >
              <kbd className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/80 text-[10px] font-mono font-medium text-foreground shadow-2xs">Esc</kbd>
              <span className="whitespace-nowrap">Dismiss</span>
            </button>
          </div>
        </div>
      </div>

      {/* Edge-case Store Selection Alerts */}
      {stores.length === 0 && (
        <div className="bg-warning/10 border border-warning/30 text-warning px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-warning shrink-0" />
            <span>
              <strong>No active store branch found:</strong> You must create or activate a store branch in the header switcher before processing sales.
            </span>
          </div>
        </div>
      )}
      {isAllStores && (
        <div className="bg-primary/10 border border-primary/30 text-primary px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-primary shrink-0" />
            <span>
              <strong>Org Overview Active:</strong> Sales must be linked to a physical store branch for FEFO batch deductions. Please select a specific branch from the header to transact.
            </span>
          </div>
        </div>
      )}

      {/* Active Prescription Linked Banner */}
      {loadedPrescription && (
        <div className="p-3 sm:p-3.5 rounded-xl border border-primary/40 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-9 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0">
              <FileText className="size-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-foreground">
                  Prescription {loadedPrescription.prescriptionNumber}
                </span>
                <Badge variant="outline" className="text-micro font-semibold bg-primary/15 text-primary border-primary/30">
                  Clinical Regimen Active
                </Badge>
                {loadedPrescription.items.some((i) => i.product?.isControlledSubstance) && (
                  <Badge variant="destructive" className="text-micro font-bold py-0 px-1.5">
                    Controlled Schedule
                  </Badge>
                )}
              </div>
              <p className="text-micro sm:text-xs text-muted-foreground mt-0.5 truncate">
                Patient: <strong className="text-foreground">{loadedPrescription.patientName}</strong> • Prescribing Doctor: <strong className="text-foreground">{loadedPrescription.doctorName}</strong>
                {loadedPrescription.doctorLicenseNumber ? ` (${loadedPrescription.doctorLicenseNumber})` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {failedPrescriptionDispense && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryPrescriptionDispense}
                disabled={isRetryingDispense}
                className="text-xs font-semibold h-8 px-3 border-warning/40 bg-warning/10 text-warning hover:bg-warning/20 gap-1.5 cursor-pointer"
              >
                {isRetryingDispense ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                <span>Retry Prescription Sync</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setLoadedPrescription(null);
                setFailedPrescriptionDispense(null);
                toast.info('Unlinked prescription from this POS cart.');
              }}
              className="text-xs text-muted-foreground hover:text-destructive h-8 px-2.5 shrink-0 gap-1.5"
              title="Unlink prescription from this transaction"
            >
              <X className="size-3.5" />
              <span className="hidden sm:inline">Unlink Rx</span>
            </Button>
          </div>
        </div>
      )}

      {/* Main POS Interface Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Search & Cart Table (8 cols) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {/* Live Search & Barcode Scanner Header */}
          <Card className="shadow-2xs border-border/70 bg-card overflow-visible">
            <CardContent ref={productSearchContainerRef} className="p-3 sm:p-4 space-y-3">
              <div className="space-y-1.5 relative">
                <div className="flex items-center justify-between px-0.5">
                  <Label htmlFor="pos-search" className="text-xs font-medium flex items-center gap-1.5 text-muted-foreground">
                    <Search className="size-3.5 text-primary" />
                    <span>Scan Medicine Barcode or Search Catalog</span>
                  </Label>
                  <span className="text-[11px] text-muted-foreground font-mono hidden sm:inline">
                    Press <kbd className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/80 text-[10px] font-mono font-medium shadow-2xs">F2</kbd> to focus
                  </span>
                </div>
                <div className="relative">
                  <ScannerInput
                    ref={searchInputRef}
                    id="pos-search"
                    name="pos_barcode_search_field"
                    placeholder="Scan barcode or type medicine name / generic formula..."
                    value={searchQuery}
                    onChange={(val) => setSearchQuery(val)}
                    onScan={handleBarcodeScan}
                    onKeyDown={handleSearchKeyDown}
                    className="h-11 text-sm bg-background/50 border-border/80 rounded-lg shadow-2xs transition-all duration-200 focus:bg-background focus:border-primary focus:ring-1 focus:ring-primary/35 focus:shadow-[0_0_10px_rgba(20,184,166,0.16)] dark:focus:shadow-[0_0_12px_rgba(45,212,191,0.18)] focus-visible:bg-background focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/35 focus-visible:shadow-[0_0_10px_rgba(20,184,166,0.16)] dark:focus-visible:shadow-[0_0_12px_rgba(45,212,191,0.18)]"
                  />
                  {isSearching && (
                    <div className="pointer-events-none absolute inset-y-0 right-14 flex items-center">
                      <Loader2 className="size-4 text-primary animate-spin" />
                    </div>
                  )}

                  {/* Floating Spotlight Search Results Dropdown */}
                  {searchResults.length > 0 && (
                    <div
                      ref={searchResultsContainerRef}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute left-0 right-0 top-full mt-2 z-40 border border-border/80 rounded-xl bg-card shadow-2xl ring-1 ring-black/10 dark:ring-white/10 divide-y divide-border/60 max-h-[min(26rem,calc(100vh-220px))] overflow-y-auto animate-in fade-in-0 zoom-in-95 duration-150"
                    >
                      <div className="px-3.5 py-2 bg-muted/30 border-b border-border/60 flex items-center justify-between text-xs text-muted-foreground font-medium">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>Search Results</span>
                          <span className="text-micro font-mono px-1.5 py-0.2 rounded-full bg-primary/10 text-primary border border-primary/20">
                            {searchResults.length}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => clearSearch(false)}
                          className="hover:text-foreground flex items-center gap-1 cursor-pointer font-medium text-xs px-2 py-0.5 rounded hover:bg-muted/60 transition-colors"
                        >
                          <span>Done</span>
                          <kbd className="px-1.5 py-0.5 rounded bg-muted/60 border border-border/80 text-[10px] font-mono font-medium shadow-2xs">Esc</kbd>
                        </button>
                      </div>
                      {searchResults.map((prod, idx) => {
                        const itemConfig = getMedicineIconConfig(prod.category, prod.name, prod.unit);
                        const ItemIcon = itemConfig.Icon;
                        const sellableStock = getSellableStock(prod);
                        const sellableLoose = getSellableLooseUnits(prod);
                        const expiredStock = getExpiredStock(prod);
                        const hasAnySellable = getTotalSellableUnits(prod) > 0;
                        const isAllExpired = !hasAnySellable && expiredStock > 0;
                        const stock = sellableStock;
                        const boxPrice = prod.latestSellPrice ?? 0;
                        const packSize = getPackSize(prod);
                        const singlePrice = getSingleUnitPrice(prod);
                        const isPriority = Boolean((prod.attributes as Record<string, unknown>)?.isPriority);

                        const unitItem = cart.find((item) => item.product.id === prod.id && item.unitType === 'UNIT');
                        const boxItem = cart.find((item) => item.product.id === prod.id && item.unitType === 'BOX');
                        const unitQty = unitItem ? unitItem.quantity : 0;
                        const boxQty = boxItem ? boxItem.quantity : 0;
                        const inCartTotal = unitQty + boxQty;

                        const { maxAllowed: unitsAddable, remainingUnits, totalAvailableUnits } = getMaxAllowedQuantity(
                          cart,
                          prod,
                          'UNIT',
                          unitItem ? cart.indexOf(unitItem) : -1
                        );
                        const { maxAllowed: boxesAddable } = getMaxAllowedQuantity(
                          cart,
                          prod,
                          'BOX',
                          boxItem ? cart.indexOf(boxItem) : -1
                        );

                        return (
                          <div
                            key={prod.id}
                            data-result-index={idx}
                            className={`p-3 transition-colors text-xs sm:text-sm ${
                              idx === selectedResultIndex ? 'bg-primary/5' : ''
                            } ${!hasAnySellable ? 'opacity-65 hover:bg-destructive/5' : 'hover:bg-muted/40'}`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                              {/* Product Info Column - Clicking row adds default unit */}
                              <div
                                onClick={() => {
                                  if (isAllExpired) {
                                    checkDispenseBlocked(prod);
                                    return;
                                  }
                                  if (!hasAnySellable) return;
                                  handleDropdownIncrement(prod, packSize > 1 || sellableStock <= 0 ? 'UNIT' : 'BOX');
                                }}
                                className={`flex items-start sm:items-center gap-2.5 min-w-0 flex-1 ${
                                  !hasAnySellable ? 'cursor-not-allowed' : 'cursor-pointer'
                                }`}
                                title={
                                  isAllExpired
                                    ? 'All remaining stock is expired and quarantined'
                                    : !hasAnySellable
                                      ? 'Out of stock'
                                      : 'Click to add to cart'
                                }
                              >
                                <div className={`size-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${itemConfig.bgClass}`}>
                                  <ItemIcon className="size-4" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-foreground leading-snug break-words">
                                      {highlightMatch(prod.name, searchQuery)}
                                    </span>
                                    {prod.isControlledSubstance && (
                                      <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-destructive/10 text-destructive border border-destructive/20 shrink-0">
                                        Rx
                                      </span>
                                    )}
                                    {isPriority && <Star className="size-3 fill-amber-400 text-amber-400 shrink-0" />}
                                    {prod.genericName && (
                                      <span className="text-micro text-muted-foreground truncate font-normal">
                                        ({highlightMatch(prod.genericName, searchQuery)})
                                      </span>
                                    )}
                                    <Badge variant="outline" className="text-micro px-1.5 py-0 font-normal border-border/70 text-muted-foreground bg-muted/20 shrink-0">
                                      {formatCategory(prod.category)}
                                    </Badge>
                                    {(() => {
                                      const expiry = getProductExpiryStatus(prod.nearestExpiryDate);
                                      if (!expiry) return null;
                                      return (
                                        <Badge
                                          variant="outline"
                                          className={`text-micro px-1.5 py-0 font-medium shrink-0 ${
                                            expiry.isExpired
                                              ? 'bg-destructive/10 text-destructive border-destructive/30'
                                              : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                          }`}
                                        >
                                          {expiry.isExpired ? `Expired: ${expiry.formattedDate}` : `Exp: ${expiry.formattedDate} (${expiry.daysRemaining}d)`}
                                        </Badge>
                                      );
                                    })()}
                                    {inCartTotal > 0 && (
                                      <Badge className="bg-primary/10 text-primary border-primary/25 text-micro px-1.5 py-0 font-medium shrink-0">
                                        ✓ In Cart: {unitQty > 0 && `${unitQty} ${packSize > 1 ? 'Unit' : prod.unit}${unitQty > 1 ? 's' : ''}`}{unitQty > 0 && boxQty > 0 && ' + '}{boxQty > 0 && formatUnitPlural(prod.unit || 'Box', boxQty)}
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-micro text-muted-foreground flex-wrap font-normal">
                                    {isAllExpired ? (
                                      <span className="text-destructive font-medium flex items-center gap-1">
                                        0 Sellable • {formatUnitPlural(prod.unit, expiredStock)} Expired (Quarantine)
                                      </span>
                                    ) : !hasAnySellable ? (
                                      <span className="text-destructive font-medium flex items-center gap-1">
                                        Stock: {formatUnitPlural(prod.unit, 0)} • Out of stock
                                      </span>
                                    ) : packSize > 1 ? (
                                      <span>
                                        <span className="font-mono">{packSize}</span> units/{(prod.unit || 'box').toLowerCase()} • <span className="font-mono">{singlePrice.toFixed(2)}</span> {currency}/unit • Stock:{' '}
                                        <span className="font-mono">
                                          {formatUnitPlural(prod.unit || 'Box', stock)}
                                          {sellableLoose > 0 ? ` · ${sellableLoose} ${sellableLoose === 1 ? 'unit' : 'units'}` : ''}
                                        </span>
                                      </span>
                                    ) : (
                                      <span>Stock: <span className="font-mono">{formatUnitPlural(prod.unit, stock)}</span></span>
                                    )}
                                    {hasAnySellable && expiredStock > 0 && (
                                      <span
                                        className="inline-flex items-center gap-1 text-destructive/85 font-medium"
                                        title={`${expiredStock} expired ${prod.unit}(s) on shelf are automatically excluded from POS dispensing`}
                                      >
                                        <span className="text-muted-foreground/60">·</span>
                                        <AlertTriangle className="size-3 shrink-0" />
                                        <span>{expiredStock} expired on shelf</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Quick Add / Stepper Actions Column */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-1.5 shrink-0 flex-nowrap"
                              >
                                {isAllExpired ? (
                                  <div
                                    className="h-8 px-2.5 rounded-lg text-xs font-medium gap-1 inline-flex items-center justify-center bg-destructive/10 text-destructive border border-destructive/25 whitespace-nowrap shrink-0 shadow-2xs select-none"
                                    title="All remaining stock for this medicine is expired and quarantined from POS dispensing"
                                  >
                                    <Ban className="size-3.5" />
                                    <span>Expired Stock</span>
                                  </div>
                                ) : !hasAnySellable ? (
                                  <div
                                    className="h-8 px-2.5 rounded-lg text-xs font-medium gap-1 inline-flex items-center justify-center bg-destructive/10 text-destructive border border-destructive/25 whitespace-nowrap shrink-0 shadow-2xs select-none"
                                  >
                                    <Ban className="size-3.5" />
                                    <span>Out of Stock</span>
                                  </div>
                                ) : (
                                  <>
                                    {/* Tablet/Unit Control (if packSize > 1) */}
                                    {packSize > 1 && (
                                      unitQty > 0 ? (
                                        <div className="flex items-center rounded-lg border border-primary/40 bg-primary/5 shadow-2xs overflow-hidden h-8 shrink-0">
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleDropdownDecrement(prod, 'UNIT')}
                                            className="h-8 w-7.5 rounded-none text-primary hover:bg-primary/20 shrink-0 cursor-pointer"
                                            title="Decrease unit quantity (-1)"
                                          >
                                            <Minus className="size-3" />
                                          </Button>
                                          <DraftQuantityInput
                                            value={unitQty}
                                            min={1}
                                            max={unitsAddable}
                                            onChange={(val) => handleDropdownSetQuantity(prod, 'UNIT', val)}
                                            className="h-8 w-9 text-center font-bold font-mono text-xs text-primary bg-transparent border-0 border-x border-primary/20 rounded-none px-0.5 focus-visible:ring-0"
                                            title="Type unit quantity"
                                          />
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={unitQty >= unitsAddable}
                                            onClick={() => handleDropdownIncrement(prod, 'UNIT')}
                                            className="h-8 w-7.5 rounded-none text-primary hover:bg-primary/20 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                            title={unitQty >= unitsAddable ? `All ${totalAvailableUnits} units allocated in cart` : "Increase unit quantity (+1)"}
                                          >
                                            <Plus className="size-3" />
                                          </Button>
                                          <span className="text-[10px] font-medium text-primary px-1.5 whitespace-nowrap">
                                            Unit
                                          </span>
                                        </div>
                                      ) : unitsAddable <= 0 ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          disabled
                                          className="h-8 px-2.5 text-xs font-normal gap-1 opacity-50 cursor-not-allowed border-border/60 whitespace-nowrap shrink-0"
                                          title={`All ${totalAvailableUnits} units allocated in cart`}
                                        >
                                          <span>Unit (Max)</span>
                                        </Button>
                                      ) : (
                                        <Button
                                          type="button"
                                          variant="default"
                                          size="sm"
                                          onClick={() => handleDropdownIncrement(prod, 'UNIT')}
                                          className="h-8 px-2.5 text-xs font-medium gap-1 shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
                                          title={`Add 1 Unit (${singlePrice.toFixed(0)} ${currency})`}
                                        >
                                          <Plus className="size-3.5" />
                                          <span>Unit ({singlePrice.toFixed(0)} {currency})</span>
                                        </Button>
                                      )
                                    )}

                                    {/* Box / Main Unit Control */}
                                    {packSize > 1 ? (
                                      boxQty > 0 ? (
                                        <div className="flex items-center rounded-lg border border-border/80 bg-muted/40 shadow-2xs overflow-hidden h-8 shrink-0">
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleDropdownDecrement(prod, 'BOX')}
                                            className="h-8 w-7.5 rounded-none text-muted-foreground hover:text-foreground hover:bg-muted shrink-0 cursor-pointer"
                                            title="Decrease box quantity (-1)"
                                          >
                                            <Minus className="size-3" />
                                          </Button>
                                          <DraftQuantityInput
                                            value={boxQty}
                                            min={1}
                                            max={boxesAddable}
                                            onChange={(val) => handleDropdownSetQuantity(prod, 'BOX', val)}
                                            className="h-8 w-9 text-center font-medium font-mono text-xs text-foreground bg-transparent border-0 border-x border-border/60 rounded-none px-0.5 focus-visible:ring-0"
                                            title="Type box quantity"
                                          />
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={boxQty >= boxesAddable}
                                            onClick={() => handleDropdownIncrement(prod, 'BOX')}
                                            className="h-8 w-7.5 rounded-none text-muted-foreground hover:text-foreground hover:bg-muted shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                            title={
                                              boxQty >= boxesAddable
                                                ? remainingUnits < packSize
                                                  ? `Cannot add full box: only ${remainingUnits} loose units remaining in stock`
                                                  : 'Max boxes in cart'
                                                : "Increase box quantity (+1)"
                                            }
                                          >
                                            <Plus className="size-3" />
                                          </Button>
                                          <span className="text-[10px] font-medium text-muted-foreground px-1.5 whitespace-nowrap">
                                            Box
                                          </span>
                                        </div>
                                      ) : boxesAddable <= 0 ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          disabled
                                          className="h-8 px-2.5 text-xs font-normal gap-1 opacity-50 cursor-not-allowed border-border/60 whitespace-nowrap shrink-0"
                                          title={
                                            remainingUnits < packSize
                                              ? `Cannot add full box: only ${remainingUnits} loose units remaining in stock`
                                              : 'Max boxes in cart'
                                          }
                                        >
                                          <span>Box (Max)</span>
                                        </Button>
                                      ) : (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => handleDropdownIncrement(prod, 'BOX')}
                                          className="h-8 px-2.5 text-xs font-medium gap-1 bg-card hover:bg-muted/50 text-foreground border-border/70 whitespace-nowrap shrink-0 cursor-pointer"
                                          title={`Add full Box (${boxPrice.toFixed(0)} ${currency})`}
                                        >
                                          <Plus className="size-3.5" />
                                          <span>Box ({boxPrice.toFixed(0)} {currency})</span>
                                        </Button>
                                      )
                                    ) : (
                                      /* Single-Unit Item (Syrups, Injections, Drops, etc.) */
                                      boxQty > 0 ? (
                                        <div className="flex items-center rounded-lg border border-primary/40 bg-primary/5 shadow-2xs overflow-hidden h-8 shrink-0">
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => handleDropdownDecrement(prod, 'BOX')}
                                            className="h-8 w-7.5 rounded-none text-primary hover:bg-primary/20 shrink-0 cursor-pointer"
                                            title={`Decrease ${prod.unit} quantity (-1)`}
                                          >
                                            <Minus className="size-3" />
                                          </Button>
                                          <DraftQuantityInput
                                            value={boxQty}
                                            min={1}
                                            max={boxesAddable}
                                            onChange={(val) => handleDropdownSetQuantity(prod, 'BOX', val)}
                                            className="h-8 w-9 text-center font-bold font-mono text-xs text-primary bg-transparent border-0 border-x border-primary/20 rounded-none px-0.5 focus-visible:ring-0"
                                            title={`Type ${prod.unit} quantity`}
                                          />
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={boxQty >= boxesAddable}
                                            onClick={() => handleDropdownIncrement(prod, 'BOX')}
                                            className="h-8 w-7.5 rounded-none text-primary hover:bg-primary/20 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                            title={boxQty >= boxesAddable ? `All ${totalAvailableUnits} ${prod.unit}s allocated in cart` : `Increase ${prod.unit} quantity (+1)`}
                                          >
                                            <Plus className="size-3" />
                                          </Button>
                                          <span className="text-[10px] font-medium text-primary px-1.5 whitespace-nowrap">
                                            {prod.unit}
                                          </span>
                                        </div>
                                      ) : boxesAddable <= 0 ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          disabled
                                          className="h-8 px-2.5 text-xs font-normal gap-1 opacity-50 cursor-not-allowed border-border/60 whitespace-nowrap shrink-0"
                                          title={`All ${totalAvailableUnits} ${prod.unit}s allocated in cart`}
                                        >
                                          <span>{prod.unit} (Max)</span>
                                        </Button>
                                      ) : (
                                        <Button
                                          type="button"
                                          variant="default"
                                          size="sm"
                                          onClick={() => handleDropdownIncrement(prod, 'BOX')}
                                          className="h-8 px-2.5 text-xs font-medium gap-1 shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
                                          title={`Add 1 ${prod.unit} (${boxPrice.toFixed(0)} ${currency})`}
                                        >
                                          <Plus className="size-3.5" />
                                          <span>{prod.unit} ({boxPrice.toFixed(0)} {currency})</span>
                                        </Button>
                                      )
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Top Seller Speed-Dial Quick-Add Bar */}
                {topSellers.length > 0 && (
                  <div className="pt-1.5">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1.5">
                      <Star className="size-3.5 fill-amber-400 text-amber-400" />
                      <span>Top Seller Quick Dial:</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {topSellers.map((prod) => {
                        const hasSellable = getTotalSellableUnits(prod) > 0;
                        const expired = getExpiredStock(prod);
                        const isAllExpired = !hasSellable && expired > 0;
                        const isOutOfStock = !hasSellable;
                        return (
                          <Button
                            key={prod.id}
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isOutOfStock}
                            onClick={() => addToCart(prod)}
                            className={`h-7 text-xs gap-1.5 font-medium rounded-lg shadow-2xs border-border/70 ${
                              isOutOfStock
                                ? 'opacity-50 border-destructive/30 text-destructive cursor-not-allowed'
                                : 'bg-card hover:bg-muted/50 text-foreground'
                            }`}
                          >
                            <Star className="size-3 fill-amber-400 text-amber-400" />
                            <span>{prod.name}</span>
                            {isAllExpired ? (
                              <span className="text-micro font-medium text-destructive">
                                (Expired)
                              </span>
                            ) : isOutOfStock ? (
                              <span className="text-micro font-medium text-destructive">
                                (Out)
                              </span>
                            ) : (
                              prod.latestSellPrice !== null && prod.latestSellPrice !== undefined && (
                                <span className="text-micro text-muted-foreground font-mono">
                                  {prod.latestSellPrice.toFixed(0)} {currency}
                                </span>
                              )
                            )}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Running Cart Section */}
          <PosCartSection
            cart={cart}
            onClearCart={clearCart}
            onRemoveItem={removeFromCart}
            onUpdateQuantity={updateQuantity}
            onUpdateUnitPrice={updateUnitPrice}
            onUpdateDiscount={updateItemDiscount}
            onToggleUnitType={toggleUnitType}
            onOpenPackSizeModal={handleOpenPackSizeModal}
          />
        </div>

        {/* Right Column: Checkout Sidebar (4-5 cols) */}
        <PosPaymentSidebar
          cart={cart}
          totals={totals}
          selectedCustomer={selectedCustomer}
          onSelectCustomer={setSelectedCustomer}
          customerSearchQuery={customerSearchQuery}
          onCustomerSearchChange={setCustomerSearchQuery}
          customerSearchResults={customerSearchResults}
          isCustomerSearching={isCustomerSearching}
          isCustomerDropdownOpen={isCustomerDropdownOpen}
          onCustomerDropdownOpenChange={setIsCustomerDropdownOpen}
          onClearCustomerSearch={() => {
            setCustomerSearchQuery('');
            setCustomerSearchResults([]);
            setIsCustomerDropdownOpen(false);
          }}
          customerSearchRef={customerSearchRef}
          customerName={customerName}
          onCustomerNameChange={setCustomerName}
          customerPhone={customerPhone}
          onCustomerPhoneChange={setCustomerPhone}
          onOpenAddCustomerModal={() => setIsAddCustomerModalOpen(true)}
          hasControlledMedicine={hasControlledMedicine}
          isSelfDoctor={isSelfDoctor}
          onIsSelfDoctorChange={setIsSelfDoctor}
          doctorName={doctorName}
          onDoctorNameChange={setDoctorName}
          doctorInputRef={doctorInputRef}
          overallDiscount={overallDiscount}
          onOverallDiscountChange={setOverallDiscount}
          overallDiscountType={overallDiscountType}
          onOverallDiscountTypeChange={setOverallDiscountType}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={setPaymentMethod}
          cashTendered={cashTendered}
          onCashTenderedChange={setCashTendered}
          cashInputRef={cashInputRef}
          tenderedNum={tenderedNum}
          changeDue={changeDue}
          isSubmitting={isSubmitting}
          onCheckout={handleCheckout}
        />
      </div>

      {/* Post-Checkout Receipt Success Modal Dialog */}
      <ReceiptModal
        open={isReceiptOpen}
        onOpenChange={setIsReceiptOpen}
        sale={completedSale}
        storeName={activeStore?.name}
        onNextSale={() => {
          setIsReceiptOpen(false);
          setCompletedSale(null);
          focusSearchInput();
        }}
      />

      {/* Recent Sales History & Void Dialog Modal */}
      <RecentSalesModal
        open={isRecentSalesOpen}
        onOpenChange={setIsRecentSalesOpen}
        recentSales={recentSales}
        isLoading={isLoadingRecentSales}
        onRefresh={fetchRecentSales}
        storeName={activeStore?.name}
      />

      {/* IndexedDB Offline Transaction Queue Modal */}
      <OfflineSyncModal
        open={isOfflineModalOpen}
        onOpenChange={setIsOfflineModalOpen}
        onSyncComplete={checkPendingOfflineSales}
        isOnline={isOnline}
      />

      {/* Quick Customer Registration Modal */}
      <CustomerModal
        isOpen={isAddCustomerModalOpen}
        onClose={() => setIsAddCustomerModalOpen(false)}
        onSuccess={(newCust) => {
          if (newCust) {
            setSelectedCustomer(newCust);
            setCustomerName(newCust.name);
            setCustomerPhone(newCust.phone || '');
            void posLocalDataService.saveLocalCustomer(newCust);
            toast.success(`Customer "${newCust.name}" selected.`);
          }
        }}
      />

      {/* Pack Size Configuration Dialog Modal */}
      <PosPackSizeModal
        isOpen={packSizeModal.isOpen}
        onOpenChange={(open) => setPackSizeModal((prev) => ({ ...prev, isOpen: open }))}
        productName={packSizeModal.productName}
        packSize={packSizeModal.packSize}
        onPackSizeChange={(size) => setPackSizeModal((prev) => ({ ...prev, packSize: size }))}
        onSave={handleSavePackSize}
        canEdit={Boolean(isOwner || isManager || canManageInventory)}
      />

      {/* Link Unregistered QR Code / Barcode to Medicine Dialog */}
      <PosLinkBarcodeModal
        isOpen={linkCodeModal.isOpen}
        onOpenChange={(open) => setLinkCodeModal((prev) => ({ ...prev, isOpen: open }))}
        scannedCode={linkCodeModal.scannedCode}
        parsedData={linkCodeModal.parsedData}
        query={linkCodeModal.query}
        onQueryChange={(query) => setLinkCodeModal((prev) => ({ ...prev, query }))}
        results={linkCodeModal.results}
        isSearching={linkCodeModal.isSearching}
        isLinking={linkCodeModal.isLinking}
        onLinkProduct={handleLinkCodeToProduct}
      />
    </div>
  );
}

export const PosTerminal = POSTerminal;

