import { usePricing } from '../context/PricingContext';
import React, { useState, useEffect } from 'react';
import { User, ShieldCheck, PhoneCall, CheckCircle2, LogOut, Car, AlertTriangle, Sparkles, MapPin, Mail, Phone, Truck, Trash2, Package, RefreshCw, Lock, FileDown } from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { CUSTOMER_API } from '../config/api';
import { downloadCarFrndInvoice } from '../utils/invoicePdf';

export default function AccountModal({ isOpen, onClose, onOpenOrderTag, onNavigate }) {
  const { customerPrice = 490 } = usePricing();
  const { customer, token, isLoggedIn, openSignInModal, openSignOutModal, updateCustomerProfile, logout, showToast } = useCustomerAuth();
  const [savingTagKey, setSavingTagKey] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [myOrders, setMyOrders] = useState(() => (Array.isArray(customer?.orders) ? customer.orders : []));
  const [loadingOrders, setLoadingOrders] = useState(false);

  const fetchMyOrders = async () => {
    if (!token) return;
    setLoadingOrders(true);
    try {
      const res = await fetch(CUSTOMER_API.myOrders, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        if (Array.isArray(d.orders)) {
          setMyOrders(d.orders);
        }
      }
    } catch (err) {
      console.warn('Could not load customer orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (customer && Array.isArray(customer.orders)) {
      setMyOrders(customer.orders);
    }
    if (isOpen && isLoggedIn && token) {
      fetchMyOrders();
    }
    if (!isOpen) setConfirmDelete(false);
  }, [customer, isOpen, isLoggedIn, token]);

  const getOrderStepRank = (status) => {
    const st = String(status || 'Confirmed').toLowerCase();
    if (st.includes('deliver')) return 5;
    if (st.includes('out')) return 4;
    if (st.includes('dispatch')) return 3;
    if (st.includes('print')) return 2;
    return 1;
  };

  const getOrderStatusBadgeStyle = (status) => {
    const st = String(status || 'Confirmed').toLowerCase();
    if (st.includes('deliver')) return { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', label: 'Delivered' };
    if (st.includes('out')) return { bg: '#FEF3C7', color: '#B45309', border: '#FDE68A', label: 'Out for Delivery' };
    if (st.includes('dispatch')) return { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: 'Dispatched' };
    if (st.includes('print')) return { bg: '#F5F3FF', color: '#6D28D9', border: '#DDD6FE', label: 'Printed & Encoded' };
    return { bg: '#FFF0F6', color: '#BE185D', border: '#FBCFE8', label: status || 'Confirmed' };
  };

  const handleToggleTagPreference = async (tagId, field, nextVal) => {
    if (!tagId) return;
    const prevVehicles = Array.isArray(customer?.vehicles) ? customer.vehicles : [];
    const targetTag = prevVehicles.find((v) => v.tag_id === tagId);
    const nextFwd = field === 'call_forwarding_enabled' ? nextVal : targetTag?.call_forwarding_enabled !== false;
    const nextTow = field === 'towing_alerts_enabled' ? nextVal : targetTag?.towing_alerts_enabled !== false;

    // Optimistic update for this specific sticker only
    const updatedVehicles = prevVehicles.map((v) =>
      v.tag_id === tagId
        ? { ...v, call_forwarding_enabled: nextFwd, towing_alerts_enabled: nextTow }
        : v
    );
    updateCustomerProfile({ vehicles: updatedVehicles });

    if (!token) return;
    const lockKey = `${tagId}:${field}`;
    setSavingTagKey(lockKey);
    try {
      const res = await fetch(CUSTOMER_API.tagPreferences(tagId), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          call_forwarding_enabled: nextFwd,
          towing_alerts_enabled: nextTow,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        updateCustomerProfile({
          vehicles: prevVehicles.map((v) =>
            v.tag_id === tagId
              ? {
                  ...v,
                  call_forwarding_enabled: data.call_forwarding_enabled !== false,
                  towing_alerts_enabled: data.towing_alerts_enabled !== false,
                }
              : v
          ),
        });
        showToast(`Settings updated for ${tagId}.`, 'success');
      } else {
        updateCustomerProfile({ vehicles: prevVehicles });
        showToast(data.error || 'Could not update sticker settings.', 'error');
      }
    } catch (err) {
      console.warn('Could not persist sticker preferences:', err);
      updateCustomerProfile({ vehicles: prevVehicles });
      showToast('Network error while saving setting.', 'error');
    } finally {
      setSavingTagKey('');
    }
  };

  const handleDeleteAccount = async () => {
    if (!token) return;
    setDeletingAccount(true);
    try {
      const res = await fetch(CUSTOMER_API.deleteAccount, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setConfirmDelete(false);
        onClose();
        logout('Your CarFrnd account has been permanently deleted.');
        if (onNavigate) onNavigate('home');
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Unable to delete account right now.', 'error');
      }
    } catch {
      showToast('Network error deleting account.', 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="account-modal-backdrop" onClick={onClose}>
      <div className="account-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="drawer-mobile-handle"><span></span></div>

        {isLoggedIn ? (() => {
          const linkedVehicles = Array.isArray(customer?.vehicles) ? customer.vehicles : [];
          const hasLinkedTag = linkedVehicles.length > 0;
          return (
          <div className="account-dashboard-view">
            {/* Sticky User Profile Header */}
            <div className="account-profile-header">
              <div className="profile-avatar">
                <div className="avatar-letter">
                  {(customer?.name || 'C').charAt(0).toUpperCase()}
                </div>
              </div>
              <div className="profile-info">
                <div className="profile-name-row">
                  <h4>{customer?.name || 'CarFrnd Member'}</h4>
                  <span
                    className="account-verified-badge"
                    style={
                      hasLinkedTag
                        ? undefined
                        : { background: '#EFF6FF', color: '#1D4ED8', borderColor: '#BFDBFE' }
                    }
                  >
                    <ShieldCheck size={12} /> {hasLinkedTag ? 'Verified Owner' : 'Verified Account'}
                  </span>
                </div>
                <div className="profile-meta-row">
                  <span className="profile-phone">{customer?.phone}</span>
                  {customer?.city && (
                    <span className="profile-city-badge">
                      <MapPin size={11} color="#FF2B85" />
                      {customer.city}
                    </span>
                  )}
                </div>
                {customer?.email && (
                  <span className="profile-email-text">{customer.email}</span>
                )}
              </div>
              <button className="account-close-btn" onClick={onClose} aria-label="Close drawer">×</button>
            </div>

            {/* Scrollable Body */}
            <div className="account-drawer-body">
            {/* Your CarFrnd Tags Box */}
            <div className="account-section">
              <div className="section-title-row">
                <span className="section-label">YOUR CARFRND TAGS</span>
                <span
                  className="badge-active"
                  style={
                    hasLinkedTag
                      ? undefined
                      : { background: '#F8FAFC', color: '#475569', borderColor: '#CBD5E1' }
                  }
                >
                  {hasLinkedTag ? `${linkedVehicles.length} Active & Linked` : '0 Activated • Ready to Activate'}
                </span>
              </div>

              {hasLinkedTag ? (
                <div className="vehicles-list-wrap">
                  {linkedVehicles.map((v, i) => {
                    const tagCallOn = v.call_forwarding_enabled !== false;
                    const tagAlertOn = v.towing_alerts_enabled !== false;
                    const tagId = v.tag_id || 'CF-TAG';
                    return (
                      <div key={tagId || i} className="vehicle-tag-card">
                        <div className="v-card-top">
                          <div className="v-plate-wrap">
                            <Car size={16} color="#FF2B85" />
                            <span className="v-number">{v.reg_number}</span>
                          </div>
                          <span className="v-status-pill">
                            <span className="dot-green"></span> ACTIVE • LINKED
                          </span>
                        </div>

                        <div className="v-details-grid">
                          <div className="detail-item">
                            <span className="detail-lbl">Tag ID</span>
                            <span className="detail-val highlight">{tagId}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-lbl">Model</span>
                            <span className="detail-val">{v.make_model || 'Vehicle'}</span>
                          </div>
                        </div>

                        <div
                          className="tag-controls-list"
                          style={{
                            borderTop: '1px solid #E2E8F0',
                            paddingTop: 10,
                            marginTop: 2,
                            gap: 9,
                          }}
                        >
                          <div className="control-row">
                            <div className="control-meta">
                              <PhoneCall size={14} color={tagCallOn ? '#059669' : '#94A3B8'} style={{ flexShrink: 0 }} />
                              <span>Anonymous Masked Call Forwarding</span>
                            </div>
                            <label className="toggle-switch" title={`Toggle masked calling for ${tagId}`}>
                              <input
                                type="checkbox"
                                disabled={savingTagKey === `${tagId}:call_forwarding_enabled`}
                                checked={tagCallOn}
                                onChange={(e) =>
                                  handleToggleTagPreference(tagId, 'call_forwarding_enabled', e.target.checked)
                                }
                              />
                              <span className="slider"></span>
                            </label>
                          </div>

                          <div className="control-row">
                            <div className="control-meta">
                              <AlertTriangle size={14} color={tagAlertOn ? '#D97706' : '#94A3B8'} style={{ flexShrink: 0 }} />
                              <span>Emergency Parking &amp; Towing Alerts</span>
                            </div>
                            <label className="toggle-switch" title={`Toggle alerts for ${tagId}`}>
                              <input
                                type="checkbox"
                                disabled={savingTagKey === `${tagId}:towing_alerts_enabled`}
                                checked={tagAlertOn}
                                onChange={(e) =>
                                  handleToggleTagPreference(tagId, 'towing_alerts_enabled', e.target.checked)
                                }
                              />
                              <span className="slider"></span>
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="vehicle-tag-card" style={{ borderStyle: 'dashed', borderColor: '#CBD5E1' }}>
                  <div className="v-card-top">
                    <div className="v-plate-wrap">
                      <Car size={16} color="#64748B" />
                      <span className="v-number">No Tag Activated Yet</span>
                    </div>
                    <span
                      className="v-status-pill"
                      style={{ background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}
                    >
                      READY TO ACTIVATE
                    </span>
                  </div>

                  <div className="v-details-grid">
                    <div className="detail-item">
                      <span className="detail-lbl">Registered Mobile Number</span>
                      <span className="detail-val highlight">{customer?.phone}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-lbl">Tag Link Status</span>
                      <span className="detail-val" style={{ color: '#475569' }}>Unlinked (Pending Activation)</span>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.45 }}>
                    Have a CarFrnd decal ready? Tap <strong>+ Activate Tag</strong> below to link it to your vehicle and manage masked calling &amp; alert toggles for each tag individually.
                  </div>
                </div>
              )}
            </div>

            {/* Live Website Orders & Delivery Status Section */}
            <div className="account-section">
              <div className="section-title-row">
                <span className="section-label">MY ORDERS &amp; TRACKING</span>
                <button
                  type="button"
                  onClick={fetchMyOrders}
                  disabled={loadingOrders}
                  className="btn-refresh-orders"
                >
                  <RefreshCw size={12} className={loadingOrders ? 'spin' : ''} />
                  <span>{loadingOrders ? 'Syncing...' : 'Refresh'}</span>
                </button>
              </div>

              {myOrders.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {myOrders.map((ord) => {
                    const rank = getOrderStepRank(ord.status);
                    const badge = getOrderStatusBadgeStyle(ord.status);
                    const steps = ['Confirmed', 'Printed', 'Dispatched', 'Out', 'Delivered'];
                    return (
                      <div key={ord.id || ord.orderId} className="vehicle-tag-card" style={{ padding: 14, gap: 10 }}>
                        <div className="v-card-top" style={{ gap: 8, flexWrap: 'wrap' }}>
                          <div className="v-plate-wrap" style={{ fontSize: '0.92rem' }}>
                            <Package size={15} color="#FF2B85" />
                            <span>#{ord.orderId}</span>
                          </div>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '3px 9px',
                              borderRadius: 999,
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                            }}
                          >
                            {badge.label}
                          </span>
                        </div>

                        {/* 5-step horizontal delivery progress synced from Dashboard */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, alignItems: 'center' }}>
                          {steps.map((lbl, idx) => {
                            const done = rank >= idx + 1;
                            return (
                              <div key={lbl} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                <div
                                  style={{
                                    height: 5,
                                    borderRadius: 999,
                                    background: done ? '#FF2B85' : '#E2E8F0',
                                    transition: 'background 0.2s',
                                  }}
                                />
                                <span style={{ fontSize: '0.62rem', fontWeight: done ? 700 : 500, color: done ? '#0F172A' : '#94A3B8', textAlign: 'center' }}>
                                  {lbl}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="v-details-grid" style={{ padding: '8px 12px' }}>
                          <div className="detail-item">
                            <span className="detail-lbl">Tracking ID</span>
                            <span className="detail-val highlight" style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                              {ord.trackingNumber || 'TRK-PENDING'}
                            </span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-lbl">Qty / Total Paid</span>
                            <span className="detail-val">
                              {ord.quantity || 1} Tag(s) • ₹{ord.totalPrice || customerPrice}
                            </span>
                          </div>
                          {(ord.primarySerial || (ord.serialNumbers && ord.serialNumbers.length > 0)) && (
                            <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                              <span className="detail-lbl">Assigned Tag Serial(s)</span>
                              <span className="detail-val" style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>
                                {(ord.serialNumbers?.length ? ord.serialNumbers : [ord.primarySerial]).join(', ')}
                              </span>
                            </div>
                          )}
                          {ord.address && (
                            <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                              <span className="detail-lbl">Delivery Address</span>
                              <span className="detail-val" style={{ fontSize: '0.76rem', fontWeight: 600, color: '#475569' }}>
                                {ord.address}
                              </span>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.7rem', color: '#64748B' }}>
                            Ordered {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('en-IN') : ''}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => downloadCarFrndInvoice(ord)}
                              style={{
                                background: '#FFFFFF',
                                color: '#0F172A',
                                border: '1px solid #CBD5E1',
                                borderRadius: 8,
                                padding: '5px 10px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              <FileDown size={12} color="#FF2B85" /> Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                if (onNavigate) onNavigate('track-order', ord.orderId);
                              }}
                              style={{
                                background: '#0F172A',
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: 8,
                                padding: '5px 10px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              <Truck size={12} /> Full Tracking Timeline
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="vehicle-tag-card" style={{ padding: '14px 16px', gap: 6 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
                    {loadingOrders ? 'Loading your orders...' : 'No Website Tag Orders Yet'}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
                    Orders placed while signed in appear here with live dispatch &amp; courier status updates.
                  </div>
                </div>
              )}
            </div>
            </div>

            {/* Sticky Bottom Actions Footer */}
            <div className="account-drawer-footer">
            <div className="account-modal-footer">
              <button
                className="btn-secondary btn-order-more"
                onClick={() => {
                  onClose();
                  if (onNavigate) onNavigate('activate-tag');
                }}
              >
                + Activate Tag
              </button>
              <button
                className="btn-secondary btn-order-more"
                onClick={() => {
                  onClose();
                  if (onNavigate) onNavigate('track-order');
                }}
              >
                <Truck size={14} /> Track Order
              </button>
              <button
                className="btn-secondary btn-order-more"
                onClick={() => {
                  onClose();
                  if (onOpenOrderTag) onOpenOrderTag();
                }}
              >
                + Order Tag (₹{customerPrice})
              </button>
              <button
                className="btn-logout"
                onClick={() => {
                  onClose();
                  openSignOutModal();
                }}
                title="Sign Out"
              >
                <LogOut size={14} /> Sign Out
              </button>
            </div>

            {/* Delete Account Section */}
            <div className="account-delete-wrap">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#DC2626',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: 0,
                  }}
                >
                  <Trash2 size={13} /> Delete My CarFrnd Account
                </button>
              ) : (
                <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#991B1B' }}>
                    Permanently delete your account? This cannot be undone.
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      style={{
                        background: '#DC2626',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: 8,
                        padding: '6px 12px',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {deletingAccount ? 'Deleting...' : 'Yes, Delete Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      style={{
                        background: '#FFFFFF',
                        color: '#334155',
                        border: '1px solid #CBD5E1',
                        borderRadius: 8,
                        padding: '6px 12px',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
            </div>
          </div>
          );
        })() : (
          <div className="account-login-view">
            <button className="account-close-btn" onClick={onClose} aria-label="Close drawer" style={{ position: 'absolute', top: 16, right: 16 }}>×</button>
            <div className="login-avatar-circle">
              <User size={32} color="#FF2B85" />
            </div>

            <h3 className="login-title">CarFrnd Owner Portal</h3>
            <p className="login-desc">
              Sign in with your mobile number to view registered tags, emergency alert settings, and order tracking.
            </p>

            <button 
              className="btn-primary full-w"
              style={{ padding: '14px', borderRadius: '12px', fontSize: '1rem', fontWeight: 800 }}
              onClick={() => {
                onClose();
                openSignInModal();
              }}
            >
              Sign In via Mobile OTP
            </button>

            
          </div>
        )}
      </div>

      <style>{`
        .account-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.55);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          z-index: 250;
          display: flex;
          align-items: stretch;
          justify-content: flex-end;
          padding: 0;
          animation: backdropFadeIn 0.2s ease-out;
        }

        @keyframes backdropFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes drawerSlideRight {
          from { transform: translateX(100%); opacity: 0.9; }
          to { transform: translateX(0); opacity: 1; }
        }

        @keyframes drawerSlideUp {
          from { transform: translateY(100%); opacity: 0.9; }
          to { transform: translateY(0); opacity: 1; }
        }

        .account-modal-box {
          width: 100%;
          max-width: 450px;
          height: 100dvh;
          max-height: 100dvh;
          background: #FFFFFF;
          border-left: 1px solid #E2E8F0;
          border-radius: 20px 0 0 20px;
          padding: 0;
          position: relative;
          box-shadow: -16px 0 48px rgba(15, 23, 42, 0.22);
          animation: drawerSlideRight 0.28s cubic-bezier(0.16, 1, 0.3, 1);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .drawer-mobile-handle {
          display: none;
        }

        .account-close-btn {
          margin-left: auto;
          flex-shrink: 0;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: #F1F5F9;
          border: 1px solid #E2E8F0;
          color: #475569;
          font-size: 1.35rem;
          line-height: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .account-close-btn:hover {
          background: #E2E8F0;
          color: #0F172A;
        }

        .account-dashboard-view {
          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
        }

        .account-profile-header {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 18px 20px 14px 20px;
          background: #FFFFFF;
          border-bottom: 1px solid #E2E8F0;
          flex-shrink: 0;
        }

        .account-drawer-body {
          flex: 1;
          overflow-y: auto;
          padding: 16px 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          -webkit-overflow-scrolling: touch;
        }

        .account-drawer-footer {
          padding: 12px 20px calc(14px + env(safe-area-inset-bottom, 0px)) 20px;
          background: #F8FAFC;
          border-top: 1px solid #E2E8F0;
          flex-shrink: 0;
        }

        .account-delete-wrap {
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px solid #E2E8F0;
          display: flex;
          justify-content: center;
        }

        .profile-avatar {
          width: 46px;
          height: 46px;
          flex-shrink: 0;
          border-radius: 50%;
          background: linear-gradient(135deg, #FF2B85 0%, #7928CA 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #FFFFFF;
          box-shadow: 0 4px 12px rgba(255, 43, 133, 0.25);
        }

        .avatar-letter {
          font-size: 1.2rem;
          font-weight: 800;
        }

        .profile-info {
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-width: 0;
          flex: 1;
        }

        .profile-name-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .profile-name-row h4 {
          margin: 0;
          font-size: 1.05rem;
          font-weight: 800;
          color: #0F172A;
        }

        .account-verified-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: #ECFDF5;
          color: #059669;
          font-size: 0.68rem;
          font-weight: 800;
          padding: 2px 7px;
          border-radius: 999px;
          border: 1px solid #A7F3D0;
          white-space: nowrap;
        }

        .profile-meta-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .profile-phone {
          font-size: 0.84rem;
          font-weight: 700;
          color: #0F172A;
        }

        .profile-city-badge {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          background: #F1F5F9;
          color: #475569;
          padding: 1px 7px;
          border-radius: 10px;
          font-size: 0.7rem;
          font-weight: 700;
        }

        .profile-email-text {
          font-size: 0.75rem;
          color: #64748B;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .account-section {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .section-title-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .section-label {
          font-size: 0.72rem;
          font-weight: 800;
          color: #64748B;
          letter-spacing: 0.4px;
          white-space: nowrap;
        }

        .btn-refresh-orders {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 8px;
          padding: 4px 10px;
          font-size: 0.72rem;
          font-weight: 700;
          color: #334155;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .badge-active {
          background: #ECFDF5;
          color: #059669;
          font-size: 0.7rem;
          font-weight: 800;
          padding: 2px 9px;
          border-radius: 12px;
          border: 1px solid #A7F3D0;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .vehicles-list-wrap {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .vehicle-tag-card {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 14px;
          padding: 13px 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .v-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .v-plate-wrap {
          display: flex;
          align-items: center;
          gap: 7px;
          font-weight: 800;
          font-size: 0.94rem;
          color: #0F172A;
          white-space: nowrap;
        }

        .v-status-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.68rem;
          font-weight: 800;
          color: #059669;
          background: #ECFDF5;
          padding: 3px 8px;
          border-radius: 12px;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .dot-green {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #10B981;
        }

        .v-details-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          padding: 9px 12px;
        }

        .detail-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }

        .detail-lbl {
          font-size: 0.68rem;
          color: #64748B;
          font-weight: 600;
        }

        .detail-val {
          font-size: 0.82rem;
          font-weight: 700;
          color: #0F172A;
          word-break: break-word;
        }

        .detail-val.highlight {
          color: #FF2B85;
        }

        .tag-controls-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-top: 2px;
        }

        .control-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          font-size: 0.8rem;
          font-weight: 600;
          color: #334155;
        }

        .control-meta {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .toggle-switch {
          position: relative;
          display: inline-block;
          width: 36px;
          height: 20px;
          flex-shrink: 0;
        }

        .toggle-switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }

        .slider {
          position: absolute;
          cursor: pointer;
          inset: 0;
          background-color: #CBD5E1;
          transition: 0.2s;
          border-radius: 20px;
        }

        .slider:before {
          position: absolute;
          content: "";
          height: 14px;
          width: 14px;
          left: 3px;
          bottom: 3px;
          background-color: white;
          transition: 0.2s;
          border-radius: 50%;
        }

        input:checked + .slider {
          background-color: #FF2B85;
        }

        input:checked + .slider:before {
          transform: translateX(16px);
        }

        .account-modal-footer {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
        }

        .btn-order-more {
          width: 100%;
          padding: 9px 10px;
          font-size: 0.8rem;
          font-weight: 700;
          border-radius: 10px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          white-space: nowrap;
        }

        .btn-logout {
          width: 100%;
          background: #FFF1F2;
          color: #E11D48;
          border: 1px solid #FECDD3;
          padding: 9px 10px;
          border-radius: 10px;
          font-weight: 700;
          font-size: 0.8rem;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          white-space: nowrap;
        }

        .btn-logout:hover {
          background: #E11D48;
          color: #FFFFFF;
        }

        .account-login-view {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 40px 24px;
          height: 100%;
        }

        .login-avatar-circle {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          background: #FFF0F6;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 16px;
        }

        .login-title {
          font-size: 1.4rem;
          font-weight: 800;
          color: #0F172A;
          margin: 0 0 8px 0;
        }

        .login-desc {
          font-size: 0.9rem;
          color: #64748B;
          line-height: 1.5;
          margin: 0 0 24px 0;
          max-width: 340px;
        }

        @media (max-width: 600px) {
          .account-modal-backdrop {
            align-items: flex-end;
            justify-content: center;
          }
          .account-modal-box {
            max-width: 100%;
            width: 100%;
            height: 92dvh;
            max-height: 92dvh;
            border-left: none;
            border-top: 1px solid #E2E8F0;
            border-radius: 24px 24px 0 0;
            box-shadow: 0 -12px 40px rgba(15, 23, 42, 0.25);
            animation: drawerSlideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1);
          }
          .drawer-mobile-handle {
            display: flex;
            justify-content: center;
            padding: 8px 0 2px 0;
            flex-shrink: 0;
          }
          .drawer-mobile-handle span {
            width: 40px;
            height: 4px;
            border-radius: 999px;
            background: #CBD5E1;
          }
          .account-profile-header {
            padding: 10px 16px 12px 16px;
          }
          .account-drawer-body {
            padding: 14px 16px;
            gap: 14px;
          }
          .account-drawer-footer {
            padding: 10px 16px calc(12px + env(safe-area-inset-bottom, 0px)) 16px;
          }
        }
      `}</style>
    </div>
  );
}
