import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { PUBLIC_API } from '../config/api';

const DEFAULT_PRICING = {
  customerPrice: 490,
  mrp: 549,
  basePrice: 25,
  gstRate: 0,
  gstEnabled: false,
  gstInclusive: true,
  deliveryFee: 0,
};

export function computeOrderPricing(sector, quantity = 1, fallback = DEFAULT_PRICING) {
  const qty = Math.max(1, Math.min(10000, Number.parseInt(String(quantity), 10) || 1));
  const rawPrice = Number(sector?.sticker_price ?? fallback.customerPrice ?? 490);
  const unitPrice = Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice * 100) / 100 : 490;

  const rawMrp = Number(sector?.mrp ?? fallback.mrp ?? 549);
  const mrp = Number.isFinite(rawMrp) && rawMrp >= unitPrice ? Math.round(rawMrp * 100) / 100 : unitPrice;

  const gstEnabled =
    sector?.gst_enabled !== undefined ? Boolean(sector.gst_enabled) : Boolean(fallback.gstEnabled);
  const rawGst = Number(sector?.gst_rate ?? fallback.gstRate ?? 0);
  const gstRate = gstEnabled && Number.isFinite(rawGst) && rawGst >= 0 ? Math.min(100, rawGst) : 0;
  const gstInclusive = sector?.gst_inclusive !== undefined ? Boolean(sector.gst_inclusive) : true;
  const deliveryFee = Math.max(0, Number(sector?.delivery_fee ?? fallback.deliveryFee ?? 0) || 0);

  const bulkDiscountQty = Math.max(0, Number.parseInt(String(sector?.bulk_discount_qty ?? 0), 10) || 0);
  const rawDiscPct = Number(sector?.bulk_discount_percent ?? 0);
  const bulkDiscountPercent =
    bulkDiscountQty > 0 && qty >= bulkDiscountQty && Number.isFinite(rawDiscPct) && rawDiscPct > 0
      ? Math.min(90, Math.round(rawDiscPct * 100) / 100)
      : 0;

  const baseSubtotal = Math.round(unitPrice * qty * 100) / 100;
  const discountAmount = Math.round(((baseSubtotal * bulkDiscountPercent) / 100) * 100) / 100;
  const discountedSubtotal = Math.round(Math.max(0, baseSubtotal - discountAmount) * 100) / 100;

  let taxableAmount = discountedSubtotal;
  let gstAmount = 0;
  let subtotalWithGst = discountedSubtotal;

  if (gstEnabled && gstRate > 0) {
    if (gstInclusive) {
      taxableAmount = Math.round((discountedSubtotal / (1 + gstRate / 100)) * 100) / 100;
      gstAmount = Math.round((discountedSubtotal - taxableAmount) * 100) / 100;
      subtotalWithGst = discountedSubtotal;
    } else {
      taxableAmount = discountedSubtotal;
      gstAmount = Math.round(((discountedSubtotal * gstRate) / 100) * 100) / 100;
      subtotalWithGst = Math.round((discountedSubtotal + gstAmount) * 100) / 100;
    }
  }

  const totalPayable = Math.round((subtotalWithGst + deliveryFee) * 100) / 100;
  const mrpTotal = Math.round(mrp * qty * 100) / 100;
  const totalSavings = Math.round(Math.max(0, mrpTotal - subtotalWithGst) * 100) / 100;

  return {
    quantity: qty,
    sectorId: sector?.id ?? null,
    sectorName: sector?.name || 'Website Orders',
    sectorCode: sector?.code || 'WEB',
    unitPrice,
    mrp,
    baseSubtotal,
    bulkDiscountQty,
    bulkDiscountPercent,
    discountAmount,
    taxableAmount,
    gstEnabled,
    gstInclusive,
    gstRate,
    gstAmount,
    deliveryFee,
    totalPayable,
    mrpTotal,
    totalSavings,
  };
}

const PricingContext = createContext({
  ...DEFAULT_PRICING,
  sectors: [],
  calculateOrderPricing: (sector, qty) => computeOrderPricing(sector, qty, DEFAULT_PRICING),
  loading: false,
});

export function PricingProvider({ children }) {
  const [pricing, setPricing] = useState(() => {
    try {
      const saved = localStorage.getItem('carfrnd_web_pricing');
      if (saved) return { ...DEFAULT_PRICING, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_PRICING;
  });
  const [sectors, setSectors] = useState([]);
  const [websiteOrdersConfig, setWebsiteOrdersConfig] = useState({
    orders_enabled: true,
    popup_badge: 'TEMPORARILY UNAVAILABLE',
    popup_title: 'Currently Out of Stock',
    popup_message:
      'Sorry! We are currently out of stock for CarFrnd Smart Tags due to high demand. Please check back soon.',
    popup_note: 'Existing activated CarFrnd Tags continue to work normally without any interruption.',
    cta_text: 'Got It',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchPricingAndSectors = async () => {
      try {
        setLoading(true);
        const [priceRes, secRes, webOrdRes] = await Promise.all([
          fetch(PUBLIC_API.pricing || 'http://localhost:5100/api/settings/pricing', { cache: 'no-store' }).catch(() => null),
          fetch(PUBLIC_API.sectors || 'http://localhost:5100/api/public/sectors', { cache: 'no-store' }).catch(() => null),
          fetch(PUBLIC_API.websiteOrdersSettings || 'http://localhost:5100/api/settings/website-orders', { cache: 'no-store' }).catch(() => null),
        ]);

        let nextPricing = pricing;
        if (priceRes?.ok) {
          const data = await priceRes.json();
          nextPricing = {
            customerPrice: Number(data.customer_price ?? 490),
            mrp: Number(data.mrp ?? 549),
            basePrice: Number(data.base_price ?? 25),
            gstRate: Number(data.gst_rate ?? 0),
            gstEnabled: Boolean(data.gst_enabled),
            gstInclusive: true,
            deliveryFee: Number(data.delivery_fee ?? 0),
          };
        }

        if (secRes?.ok) {
          const sData = await secRes.json();
          if (Array.isArray(sData.sectors)) {
            setSectors(sData.sectors);
            const webSec = sData.sectors.find((s) => s.code === 'WEB') || sData.sectors[0];
            if (webSec) {
              nextPricing = {
                ...nextPricing,
                customerPrice: Number(webSec.sticker_price ?? nextPricing.customerPrice ?? 490),
                mrp: Number(webSec.mrp ?? nextPricing.mrp ?? 549),
                gstRate: Number(webSec.gst_rate ?? nextPricing.gstRate ?? 0),
                gstEnabled: webSec.gst_enabled !== undefined ? Boolean(webSec.gst_enabled) : nextPricing.gstEnabled,
                gstInclusive: webSec.gst_inclusive !== undefined ? Boolean(webSec.gst_inclusive) : true,
                deliveryFee: Number(webSec.delivery_fee ?? nextPricing.deliveryFee ?? 0),
              };
            }
          }
        }

        if (webOrdRes?.ok) {
          const wData = await webOrdRes.json().catch(() => null);
          const s = wData?.settings || wData;
          if (s && typeof s === 'object') {
            setWebsiteOrdersConfig((prev) => ({ ...prev, ...s }));
          }
        }

        setPricing(nextPricing);
        try {
          localStorage.setItem('carfrnd_web_pricing', JSON.stringify(nextPricing));
        } catch {}
      } catch (err) {
        console.warn('Could not fetch dynamic pricing from backend, using default/cached:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPricingAndSectors();
    const handleFocus = () => fetchPricingAndSectors();
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);

  const calculateOrderPricing = useCallback(
    (sector, qty = 1) => computeOrderPricing(sector, qty, pricing),
    [pricing]
  );

  return (
    <PricingContext.Provider value={{ ...pricing, sectors, websiteOrdersConfig, calculateOrderPricing, loading }}>
      {children}
    </PricingContext.Provider>
  );
}

export function usePricing() {
  const context = useContext(PricingContext);
  if (!context) {
    return {
      ...DEFAULT_PRICING,
      sectors: [],
      websiteOrdersConfig: {
        orders_enabled: true,
        popup_badge: 'TEMPORARILY UNAVAILABLE',
        popup_title: 'Currently Out of Stock',
        popup_message:
          'Sorry! We are currently out of stock for CarFrnd Smart Tags due to high demand. Please check back soon.',
        popup_note: 'Existing activated CarFrnd Tags continue to work normally without any interruption.',
        cta_text: 'Got It',
      },
      calculateOrderPricing: (sector, qty) => computeOrderPricing(sector, qty, DEFAULT_PRICING),
      loading: false,
    };
  }
  return context;
}
