import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Search, Truck, CheckCircle2, Package, MapPin, ShieldCheck, Sparkles, HelpCircle, Lock, RefreshCw, FileDown } from 'lucide-react';
import { PAYMENT_API, CUSTOMER_API } from '../config/api';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { downloadCarFrndInvoice } from '../utils/invoicePdf';

export default function TrackOrderPage({ initialOrderId, onNavigate }) {
  const { isLoggedIn, token, customer, openSignInModal } = useCustomerAuth();
  const [orderInput, setOrderInput] = useState(initialOrderId || '');
  const [searchedId, setSearchedId] = useState(initialOrderId || '');
  const [myOrders, setMyOrders] = useState([]);
  const [orderData, setOrderData] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [searching, setSearching] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  const handleDownloadInvoice = async () => {
    if (!orderData || downloadingInvoice) return;
    setDownloadingInvoice(true);
    try {
      await downloadCarFrndInvoice(orderData);
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const loadMyOrders = useCallback(async (preferredOrderId = '') => {
    if (!isLoggedIn || !token) return;
    setSearching(true);
    try {
      const res = await fetch(CUSTOMER_API.myOrders, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.orders)) {
        setMyOrders(data.orders);
        const targetId = preferredOrderId || searchedId || initialOrderId;
        const matched =
          (targetId
            ? data.orders.find(
                (o) =>
                  String(o.orderId || '').toUpperCase() === String(targetId).toUpperCase() ||
                  String(o.trackingNumber || '').toUpperCase() === String(targetId).toUpperCase()
              )
            : null) || data.orders[0] || null;
        if (matched) {
          setOrderData(matched);
          setSearchedId(matched.orderId);
          setOrderInput((prev) => prev || matched.orderId);
          setLookupError('');
        } else {
          setOrderData(null);
          setSearchedId('');
        }
      }
    } catch {
      // ignore transient network error during background refresh
    } finally {
      setSearching(false);
    }
  }, [isLoggedIn, token, searchedId, initialOrderId]);

  const lookupOrder = async (query) => {
    if (!isLoggedIn || !token) {
      openSignInModal();
      return;
    }
    const q = String(query || '').trim();
    if (!q) return;
    setSearching(true);
    setLookupError('');
    try {
      const res = await fetch(PAYMENT_API.trackOrder(q), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.order) {
        setOrderData(data.order);
        setSearchedId(data.order.orderId || q.toUpperCase());
      } else {
        setOrderData(null);
        setLookupError(data.error || 'No matching order found under your signed-in account.');
      }
    } catch {
      setLookupError('Unable to reach CarFrnd tracking service.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (!isLoggedIn || !token) {
      setMyOrders([]);
      setOrderData(null);
      setLookupError('');
      return;
    }
    loadMyOrders(initialOrderId || '');
    const timer = setInterval(() => {
      loadMyOrders();
    }, 15000);
    return () => clearInterval(timer);
  }, [isLoggedIn, token, initialOrderId]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!orderInput.trim()) return;
    lookupOrder(orderInput);
  };

  const statusRank = (() => {
    const st = String(orderData?.status || 'Confirmed').toLowerCase();
    if (st.includes('deliver')) return 5;
    if (st.includes('out')) return 4;
    if (st.includes('dispatch')) return 3;
    if (st.includes('print')) return 2;
    return 1;
  })();

  const formatShortDate = (dateVal) => {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const addDaysLabel = (baseDateVal, minDays, maxDays) => {
    const d1 = new Date(baseDateVal);
    if (Number.isNaN(d1.getTime())) return 'Pending';
    d1.setDate(d1.getDate() + minDays);
    if (minDays === maxDays) return formatShortDate(d1);
    const d2 = new Date(baseDateVal);
    d2.setDate(d2.getDate() + maxDays);
    const s1 = d1.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const s2 = d2.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    return `${s1} – ${s2}`;
  };

  const orderDateLabel = orderData?.createdAt
    ? new Date(orderData.createdAt).toLocaleString('en-IN')
    : '';
  const updatedDateLabel = orderData?.updatedAt
    ? new Date(orderData.updatedAt).toLocaleString('en-IN')
    : orderDateLabel;

  const expectedDeliveryInfo = (() => {
    if (!orderData) return { label: 'Expected Delivery', value: '—' };
    if (statusRank >= 5) {
      return { label: 'Delivered On', value: formatShortDate(orderData.updatedAt || orderData.createdAt) || 'Delivered' };
    }
    if (statusRank === 4) {
      return { label: 'Expected Delivery', value: 'Expected Today' };
    }
    if (statusRank === 3) {
      return { label: 'Expected Delivery', value: addDaysLabel(orderData.updatedAt || orderData.createdAt, 2, 3) };
    }
    return { label: 'Expected Delivery', value: addDaysLabel(orderData.createdAt, 4, 5) };
  })();

  const trackingSteps = [
    {
      id: 1,
      title: 'Order Confirmed',
      desc: `Payment of ₹${orderData?.totalPrice || 490} received via Razorpay. Order registered in the CarFrnd network.`,
      timestamp: statusRank >= 1 ? orderDateLabel : 'Pending',
      completed: statusRank >= 1,
      current: statusRank === 1,
    },
    {
      id: 2,
      title: 'Decal Printed & Encoded',
      desc: statusRank >= 2
        ? 'CarFrnd smart vehicle decal manufactured and QR encoded.'
        : 'Awaiting decal printing and QR encoding.',
      timestamp: statusRank >= 2 ? (statusRank === 2 ? updatedDateLabel : 'Completed') : 'Pending',
      completed: statusRank >= 2,
      current: statusRank === 2,
    },
    {
      id: 3,
      title: 'Dispatched via Courier',
      desc: statusRank >= 3
        ? `Handed over to courier • Tracking ID: ${orderData?.trackingNumber || 'Assigned'}`
        : 'Awaiting handover to courier partner.',
      timestamp: statusRank >= 3 ? (statusRank === 3 ? updatedDateLabel : 'Dispatched') : 'Pending',
      completed: statusRank >= 3,
      current: statusRank === 3,
    },
    {
      id: 4,
      title: 'Out for Delivery',
      desc: statusRank >= 4
        ? 'Courier executive is out for doorstep delivery.'
        : 'Awaiting courier out-for-delivery scan.',
      timestamp: statusRank >= 4 ? (statusRank === 4 ? updatedDateLabel : 'Completed') : 'Pending',
      completed: statusRank >= 4,
      current: statusRank === 4,
    },
    {
      id: 5,
      title: 'Delivered to Doorstep',
      desc: statusRank >= 5
        ? 'Package delivered. Scan or enter your Tag ID to activate on your vehicle.'
        : 'Delivery confirmation pending.',
      timestamp: statusRank >= 5 ? updatedDateLabel : 'Pending',
      completed: statusRank >= 5,
      current: statusRank === 5,
    }
  ];

  return (
    <div className="track-page-container">
      {/* Top Navigation */}
      <div className="track-nav-bar">
        <div className="container track-nav-inner">
          <button className="btn-back" onClick={() => onNavigate('home')}>
            <ArrowLeft size={18} />
            <span>Back to Home</span>
          </button>
          <div className="track-title-badge">
            <Truck size={16} color="#FF2B85" />
            <span>Live Order Tracking</span>
          </div>
        </div>
      </div>

      <div className="container track-main-content">
        {!isLoggedIn ? (
          <div className="track-search-card glass-card" style={{ flexDirection: 'column', textAlign: 'center', padding: '40px 24px', gap: 14 }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#FFF0F6', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
              <Lock size={28} color="#FF2B85" />
            </div>
            <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>
              Sign In to Track Your CarFrnd Orders
            </h2>
            <p style={{ margin: 0, maxWidth: 460, fontSize: '0.9rem', color: '#64748B', lineHeight: 1.55 }}>
              Order tracking, delivery addresses, and shipment updates are protected and only visible inside your signed-in CarFrnd customer account.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 6 }}>
              <button type="button" className="btn-primary" onClick={openSignInModal}>
                Sign In with Mobile OTP
              </button>
              <button type="button" className="btn-secondary" onClick={() => onNavigate('home')}>
                Back to Home
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* Search / Lookup Banner */}
        <div className="track-search-card glass-card">
          <div className="search-copy">
            <h2>Track Your CarFrnd Tag Order</h2>
            <p>
              Signed in as <strong>{customer?.name || customer?.phone}</strong>. Select an order below or search by your Order ID.
            </p>
          </div>

          <form onSubmit={handleSearch} className="track-input-form">
            <div className="input-group-track">
              <Search size={18} color="#94A3B8" style={{ flexShrink: 0 }} />
              <input
                type="text"
                placeholder="Enter Your Order ID"
                value={orderInput}
                onChange={(e) => setOrderInput(e.target.value)}
              />
            </div>
            <div className="track-form-actions">
              <button type="submit" className="btn-primary btn-track-submit" disabled={searching}>
                {searching ? 'Checking...' : 'Track Status'}
              </button>
              <button
                type="button"
                className="btn-secondary btn-track-refresh"
                onClick={() => loadMyOrders()}
                disabled={searching}
                title="Refresh live status from dashboard"
              >
                <RefreshCw size={15} /> Refresh
              </button>
            </div>
          </form>
        </div>

        {myOrders.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {myOrders.map((ord) => {
              const active = orderData?.orderId === ord.orderId;
              return (
                <button
                  key={ord.orderId}
                  type="button"
                  onClick={() => {
                    setOrderData(ord);
                    setSearchedId(ord.orderId);
                    setOrderInput(ord.orderId);
                    setLookupError('');
                  }}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 12,
                    border: active ? '1.5px solid #FF2B85' : '1px solid #E2E8F0',
                    background: active ? '#FFF0F6' : '#FFFFFF',
                    color: active ? '#BE185D' : '#0F172A',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span>#{ord.orderId}</span>
                  <span style={{ opacity: 0.7 }}>•</span>
                  <span>{ord.vehicleNo}</span>
                  <span style={{ background: '#F1F5F9', padding: '2px 7px', borderRadius: 999, fontSize: '0.72rem', color: '#334155' }}>
                    {ord.status || 'Confirmed'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {lookupError && (
          <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontWeight: 600, fontSize: '0.88rem' }}>
            {lookupError}
          </div>
        )}

        {orderData ? (
        <>
        {/* Live Status Header Card */}
        <div className="status-hero-card glass-card">
          <div className="status-hero-left">
            <div className="status-badge-live">
              <span className="live-dot"></span>
              <span>{(orderData.status || 'Confirmed').toUpperCase()}</span>
            </div>
            <h3 className="status-heading">{`Order #${orderData.orderId}`}</h3>
            <p className="status-sub">
              {(() => {
                const serialList = Array.isArray(orderData.serialNumbers) && orderData.serialNumbers.length > 0
                  ? orderData.serialNumbers
                  : orderData.primarySerial
                    ? [orderData.primarySerial]
                    : [];
                const serialText = serialList.length > 1
                  ? `Tag Serials: ${serialList.join(', ')} • `
                  : serialList.length === 1
                    ? `Tag Serial: ${serialList[0]} • `
                    : '';
                return `${statusRank >= 3 && orderData.trackingNumber ? `Tracking ${orderData.trackingNumber} • ` : ''}${serialText}Vehicle: ${orderData.vehicleNo || 'N/A'} • Amount: ₹${orderData.totalPrice}`;
              })()}
            </p>
          </div>

          <div className="status-hero-right">
            <div className="delivery-est-box">
              <span className="est-label">{expectedDeliveryInfo.label}</span>
              <span className="est-date">{expectedDeliveryInfo.value}</span>
              <span className="est-courier">
                Carrier: <strong>{statusRank >= 3 ? 'Express Courier Partner' : 'CarFrnd Fulfillment'}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Tracking Stepper & Order Summary Grid */}
        <div className="track-details-grid">
          {/* Left Column: Vertical Stepper */}
          <div className="stepper-col glass-card">
            <h4 className="col-heading">Shipment Timeline</h4>

            <div className="vertical-timeline">
              {trackingSteps.map((step, idx) => (
                <div
                  key={step.id}
                  className={`timeline-step ${step.completed ? 'completed' : ''} ${step.current ? 'current' : ''}`}
                >
                  <div className="step-marker-col">
                    <div className="step-circle">
                      {step.completed ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <span>{idx + 1}</span>
                      )}
                    </div>
                    {idx < trackingSteps.length - 1 && <div className="step-line"></div>}
                  </div>

                  <div className="step-content-col">
                    <div className="step-title-row">
                      <span className="step-title">{step.title}</span>
                      {step.current && <span className="current-badge">Active</span>}
                    </div>
                    <p className="step-desc">{step.desc}</p>
                    <span className="step-time">{step.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Order Details & Address */}
          <div className="info-sidebar-col">
            {/* Item Details */}
            <div className="sidebar-card glass-card">
              <div className="card-sec-head">
                <Package size={18} color="#FF2B85" />
                <span>Package Contents</span>
              </div>

              <div className="package-item-row">
                <div className="package-icon">
                  <ShieldCheck size={24} color="#FF2B85" />
                </div>
                <div className="package-meta">
                  <h5>CarFrnd Smart Contact Tag</h5>
                  <p>{orderData.vehicleNo ? `Vehicle: ${orderData.vehicleNo}` : 'CarFrnd Smart Vehicle Decal'}</p>
                  <span className="vehicle-pill">{orderData.paymentStatus || 'PAID'}</span>
                </div>
                <span className="pkg-qty">Qty: {orderData.quantity || 1}</span>
              </div>

              <div className="feature-tags-wrap">
                <span className="feat-chip">Sun &amp; Scratch Proof</span>
                <span className="feat-chip">Masked Calls</span>
                <span className="feat-chip">Windshield Safe</span>
              </div>
            </div>

            {/* Delivery Address */}
            <div className="sidebar-card glass-card">
              <div className="card-sec-head">
                <MapPin size={18} color="#FF2B85" />
                <span>Delivery Address</span>
              </div>
              <div className="address-content">
                <strong>{orderData.name}</strong>
                <p>{orderData.address}</p>
                <span className="phone-num">{`Mobile: ${orderData.phone}`}</span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="sidebar-actions-card glass-card">
              <button
                type="button"
                className="btn-secondary full-w action-btn"
                onClick={handleDownloadInvoice}
                disabled={downloadingInvoice}
                style={{ borderColor: '#CBD5E1', color: '#0F172A' }}
              >
                <FileDown size={16} color="#FF2B85" />
                <span>{downloadingInvoice ? 'Preparing Invoice PDF...' : 'Download Invoice (PDF)'}</span>
              </button>
              <button className="btn-primary full-w action-btn" onClick={() => onNavigate('activate-tag')}>
                <Sparkles size={16} />
                <span>Activate Tag Once Delivered</span>
              </button>
            </div>

            {/* Support Callout */}
            <div className="support-help-mini glass-card">
              <HelpCircle size={18} color="#FF2B85" />
              <div>
                <h6>Need tracking assistance?</h6>
                <p>Our support team can assist you with your CarFrnd Tag.</p>
                <a href="mailto:support@carfrnd.com">Email: support@carfrnd.com</a>
              </div>
            </div>
          </div>
        </div>
        </>
        ) : !lookupError && (
          <div className="glass-card" style={{ padding: '28px 22px', textAlign: 'center', color: '#475569' }}>
            <Package size={32} color="#FF2B85" style={{ marginBottom: 8 }} />
            <h4 style={{ margin: '0 0 6px 0', color: '#0F172A' }}>
              {searching ? 'Checking your orders...' : 'No Orders Selected'}
            </h4>
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              Enter your Order ID (e.g. <code>CF-656690</code>) above to view live shipment updates for orders placed under your account.
            </p>
          </div>
        )}
          </>
        )}
      </div>

      <style>{`
        .track-page-container {
          min-height: 100vh;
          background: #F8FAFC;
          padding-top: 86px;
          padding-bottom: 60px;
        }

        .track-nav-bar {
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid #E2E8F0;
          padding: 12px 0;
          margin-bottom: 24px;
        }

        .track-nav-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .btn-back {
          background: none;
          border: 1px solid #CBD5E1;
          padding: 8px 14px;
          border-radius: 10px;
          font-weight: 700;
          font-size: 0.88rem;
          color: #334155;
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .btn-back:hover {
          background: #F1F5F9;
          color: #0F172A;
        }

        .track-title-badge {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          font-weight: 800;
          color: #0F172A;
          background: var(--magenta-light);
          border: 1px solid var(--magenta-border);
          padding: 6px 14px;
          border-radius: 20px;
        }

        .track-main-content {
          max-width: 1020px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        /* Search Card */
        .track-search-card {
          padding: 24px 28px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: var(--radius-xl);
        }

        .search-copy h2 {
          font-size: 1.3rem;
          font-weight: 900;
          color: #0F172A;
          margin-bottom: 4px;
        }

        .search-copy p {
          font-size: 0.84rem;
          color: #64748B;
        }

        .search-copy code {
          background: #F1F5F9;
          padding: 2px 6px;
          border-radius: 4px;
          color: var(--magenta);
          font-weight: 800;
        }

        .track-input-form {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .input-group-track {
          display: flex;
          align-items: center;
          gap: 10px;
          background: #F8FAFC;
          border: 1.5px solid #CBD5E1;
          border-radius: 10px;
          padding: 0 14px;
          height: 44px;
          width: 260px;
          min-width: 0;
        }

        .input-group-track input {
          border: none;
          background: transparent;
          font-size: 0.88rem;
          outline: none;
          width: 100%;
          min-width: 0;
          color: #0F172A;
          font-weight: 600;
        }

        .track-form-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .btn-track-submit {
          height: 44px;
          padding: 0 18px;
          font-size: 0.88rem;
          white-space: nowrap;
          border-radius: 10px;
        }

        .btn-track-refresh {
          height: 44px;
          padding: 0 14px;
          font-size: 0.86rem;
          font-weight: 700;
          border-radius: 10px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          white-space: nowrap;
        }

        /* Hero Status Card */
        .status-hero-card {
          background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%);
          color: #FFFFFF;
          border-radius: var(--radius-xl);
          padding: 28px 32px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 28px;
          border: 1px solid #334155;
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.15);
        }

        .status-badge-live {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(16, 185, 129, 0.2);
          border: 1px solid rgba(16, 185, 129, 0.4);
          color: #34D399;
          font-size: 0.72rem;
          font-weight: 900;
          padding: 4px 12px;
          border-radius: 20px;
          margin-bottom: 10px;
        }

        .live-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10B981;
          box-shadow: 0 0 10px #10B981;
        }

        .status-heading {
          font-size: 1.6rem;
          font-weight: 900;
          color: #FFFFFF;
          margin-bottom: 6px;
        }

        .status-sub {
          font-size: 0.88rem;
          color: #94A3B8;
          max-width: 480px;
          line-height: 1.5;
        }

        .status-sub strong {
          color: #FFFFFF;
        }

        .delivery-est-box {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(8px);
          padding: 16px 20px;
          border-radius: 14px;
          text-align: right;
          min-width: 260px;
        }

        .est-label {
          font-size: 0.72rem;
          color: #94A3B8;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          display: block;
          margin-bottom: 4px;
        }

        .est-date {
          font-family: var(--font-heading);
          font-size: 1.25rem;
          font-weight: 900;
          color: #FF2B85;
          display: block;
          margin-bottom: 4px;
        }

        .est-courier {
          font-size: 0.75rem;
          color: #CBD5E1;
          display: block;
        }

        /* Timeline Grid */
        .track-details-grid {
          display: grid;
          grid-template-columns: 1.3fr 0.8fr;
          gap: 20px;
        }

        .stepper-col {
          padding: 28px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: var(--radius-xl);
        }

        .col-heading {
          font-size: 1.15rem;
          font-weight: 900;
          color: #0F172A;
          margin-bottom: 24px;
        }

        /* Vertical Stepper */
        .vertical-timeline {
          display: flex;
          flex-direction: column;
        }

        .timeline-step {
          display: flex;
          gap: 18px;
          position: relative;
        }

        .step-marker-col {
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .step-circle {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: #F1F5F9;
          border: 2px solid #CBD5E1;
          color: #64748B;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 0.85rem;
          flex-shrink: 0;
          z-index: 2;
          transition: all 0.2s;
        }

        .timeline-step.completed .step-circle {
          background: #ECFDF5;
          border-color: #10B981;
          color: #059669;
        }

        .timeline-step.current .step-circle {
          background: #FFF0F6;
          border-color: var(--magenta);
          color: var(--magenta);
          box-shadow: 0 0 12px rgba(255, 43, 133, 0.4);
        }

        .step-line {
          width: 2px;
          flex-grow: 1;
          background: #E2E8F0;
          min-height: 44px;
          margin: 4px 0;
        }

        .timeline-step.completed .step-line {
          background: #A7F3D0;
        }

        .step-content-col {
          padding-bottom: 28px;
          flex: 1;
        }

        .step-title-row {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 4px;
        }

        .step-title {
          font-size: 0.98rem;
          font-weight: 800;
          color: #0F172A;
        }

        .timeline-step.current .step-title {
          color: var(--magenta);
        }

        .current-badge {
          font-size: 0.65rem;
          font-weight: 900;
          background: var(--magenta);
          color: #FFFFFF;
          padding: 1px 7px;
          border-radius: 4px;
        }

        .step-desc {
          font-size: 0.82rem;
          color: #64748B;
          line-height: 1.45;
          margin-bottom: 4px;
        }

        .step-time {
          font-size: 0.74rem;
          color: #94A3B8;
          font-weight: 600;
        }

        /* Info Sidebar */
        .info-sidebar-col {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .sidebar-card {
          padding: 20px 22px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: var(--radius-lg);
        }

        .card-sec-head {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 14px;
          padding-bottom: 10px;
          border-bottom: 1px solid #F1F5F9;
        }

        .package-item-row {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;
        }

        .package-icon {
          width: 44px;
          height: 44px;
          border-radius: 10px;
          background: var(--magenta-light);
          border: 1px solid var(--magenta-border);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .package-meta h5 {
          font-size: 0.92rem;
          font-weight: 800;
          color: #0F172A;
          margin: 0 0 2px 0;
        }

        .package-meta p {
          font-size: 0.76rem;
          color: #64748B;
          margin: 0 0 4px 0;
        }

        .vehicle-pill {
          display: inline-block;
          font-size: 0.7rem;
          font-weight: 800;
          color: #0F172A;
          background: #F1F5F9;
          padding: 2px 6px;
          border-radius: 4px;
          font-family: monospace;
        }

        .pkg-qty {
          font-size: 0.8rem;
          font-weight: 800;
          color: #64748B;
        }

        .feature-tags-wrap {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }

        .feat-chip {
          font-size: 0.68rem;
          font-weight: 700;
          color: #475569;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          padding: 3px 8px;
          border-radius: 6px;
        }

        .address-content strong {
          font-size: 0.9rem;
          color: #0F172A;
          display: block;
          margin-bottom: 4px;
        }

        .address-content p {
          font-size: 0.82rem;
          color: #64748B;
          line-height: 1.45;
          margin-bottom: 6px;
        }

        .phone-num {
          font-size: 0.78rem;
          color: #334155;
          font-weight: 700;
        }

        .sidebar-actions-card {
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .action-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 11px;
          font-size: 0.86rem;
        }

        .support-help-mini {
          padding: 16px 18px;
          background: var(--magenta-light);
          border: 1px solid var(--magenta-border);
          border-radius: var(--radius-lg);
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .support-help-mini h6 {
          font-size: 0.85rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 2px;
        }

        .support-help-mini p {
          font-size: 0.78rem;
          color: #64748B;
          margin-bottom: 4px;
        }

        .support-help-mini a {
          font-size: 0.78rem;
          color: var(--magenta);
          font-weight: 800;
          text-decoration: underline;
        }

        @media (max-width: 860px) {
          .track-details-grid {
            grid-template-columns: 1fr;
          }
          .status-hero-card {
            flex-direction: column;
            align-items: flex-start;
          }
          .delivery-est-box {
            width: 100%;
            text-align: left;
          }
          .track-search-card {
            flex-direction: column;
            align-items: stretch;
            padding: 18px 16px;
            gap: 14px;
          }
          .track-input-form {
            width: 100%;
            flex-direction: column;
            align-items: stretch;
            gap: 10px;
          }
          .input-group-track {
            width: 100%;
            flex: none;
          }
          .track-form-actions {
            display: grid;
            grid-template-columns: 1fr auto;
            gap: 8px;
            width: 100%;
          }
          .btn-track-submit,
          .btn-track-refresh {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
