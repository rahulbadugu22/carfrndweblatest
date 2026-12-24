import { usePricing } from '../context/PricingContext';
import React, { useState, useEffect } from 'react';
import { User, ShieldCheck, PhoneCall, CheckCircle2, LogOut, Car, AlertTriangle, Sparkles, MapPin, Mail, Phone, Truck, Trash2, Package, RefreshCw, Lock } from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { CUSTOMER_API } from '../config/api';

export default function AccountModal({ isOpen, onClose, onOpenOrderTag, onNavigate }) {
  const { customerPrice = 490 } = usePricing();
  const { customer, token, isLoggedIn, openSignInModal, openSignOutModal, updateCustomerProfile, logout, showToast } = useCustomerAuth();
  const [callForwarding, setCallForwarding] = useState(customer?.call_forwarding_enabled !== false);
  const [towingAlerts, setTowingAlerts] = useState(customer?.towing_alerts_enabled !== false);
  const [savingPrefs, setSavingPrefs] = useState(false);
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
    if (customer) {
      setCallForwarding(customer.call_forwarding_enabled !== false);
      setTowingAlerts(customer.towing_alerts_enabled !== false);
      if (Array.isArray(customer.orders)) {
        setMyOrders(customer.orders);
      }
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

  const handleTogglePreference = async (field, nextVal) => {
    const nextFwd = field === 'call_forwarding_enabled' ? nextVal : callForwarding;
    const nextTow = field === 'towing_alerts_enabled' ? nextVal : towingAlerts;
    setCallForwarding(nextFwd);
    setTowingAlerts(nextTow);
    updateCustomerProfile({
      call_forwarding_enabled: nextFwd,
      towing_alerts_enabled: nextTow,
    });
    if (!token) return;
    setSavingPrefs(true);
    try {
      const res = await fetch(CUSTOMER_API.preferences, {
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
      if (res.ok) {
        showToast('Privacy setting updated & saved.', 'success');
      }
    } catch (err) {
      console.warn('Could not persist preferences:', err);
    } finally {
      setSavingPrefs(false);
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
      <div className="account-modal-box glass-card" onClick={(e) => e.stopPropagation()}>
        <button className="account-close-btn" onClick={onClose} aria-label="Close modal">×</button>

        {isLoggedIn ? (() => {
          const linkedVehicles = Array.isArray(customer?.vehicles) ? customer.vehicles : [];
          const hasLinkedTag = linkedVehicles.length > 0;
          return (
          <div className="account-dashboard-view">
            {/* User Profile Header */}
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
            </div>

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
                  {linkedVehicles.map((v, i) => (
                    <div key={i} className="vehicle-tag-card">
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
                          <span className="detail-val highlight">{v.tag_id || 'CF-TAG'}</span>
                        </div>
                        <div className="detail-item">
                          <span className="detail-lbl">Model</span>
                          <span className="detail-val">{v.make_model || 'Vehicle'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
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
                      <span className="detail-lbl">Account Mobile</span>
                      <span className="detail-val highlight">{customer?.phone}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-lbl">Tag Link Status</span>
                      <span className="detail-val" style={{ color: '#475569' }}>Unlinked (Pending Activation)</span>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.45 }}>
                    Have a CarFrnd decal ready? Tap <strong>+ Activate Tag</strong> below to link it to your vehicle and unlock calling &amp; alert features.
                  </div>
                </div>
              )}

              {/* Persistent Privacy & Alert Controls — operational only after tag activation */}
              <div className="vehicle-tag-card" style={{ marginTop: 10, opacity: hasLinkedTag ? 1 : 0.72 }}>
                {!hasLinkedTag && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '7px 10px',
                      borderRadius: 8,
                      background: '#FFFBEB',
                      border: '1px solid #FDE68A',
                      color: '#92400E',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                    }}
                  >
                    <Lock size={13} color="#D97706" />
                    <span>Activate &amp; link a CarFrnd Tag to enable Masked Calling &amp; Alerts.</span>
                  </div>
                )}
                <div className="tag-controls-list" style={{ paddingTop: 0 }}>
                  <div className="control-row" style={{ opacity: hasLinkedTag ? 1 : 0.65 }}>
                    <div className="control-meta">
                      <PhoneCall size={14} color={hasLinkedTag ? '#059669' : '#94A3B8'} />
                      <span>Anonymous Masked Call Forwarding</span>
                    </div>
                    <label className="toggle-switch" title={hasLinkedTag ? 'Toggle call forwarding' : 'Activate a tag first to enable'}>
                      <input
                        type="checkbox"
                        disabled={!hasLinkedTag || savingPrefs}
                        checked={hasLinkedTag ? callForwarding : false}
                        onChange={(e) => handleTogglePreference('call_forwarding_enabled', e.target.checked)}
                      />
                      <span className="slider" style={{ cursor: hasLinkedTag ? 'pointer' : 'not-allowed' }}></span>
                    </label>
                  </div>

                  <div className="control-row" style={{ opacity: hasLinkedTag ? 1 : 0.65 }}>
                    <div className="control-meta">
                      <AlertTriangle size={14} color={hasLinkedTag ? '#D97706' : '#94A3B8'} />
                      <span>Emergency Parking &amp; Towing Alerts</span>
                    </div>
                    <label className="toggle-switch" title={hasLinkedTag ? 'Toggle parking & towing alerts' : 'Activate a tag first to enable'}>
                      <input
                        type="checkbox"
                        disabled={!hasLinkedTag || savingPrefs}
                        checked={hasLinkedTag ? towingAlerts : false}
                        onChange={(e) => handleTogglePreference('towing_alerts_enabled', e.target.checked)}
                      />
                      <span className="slider" style={{ cursor: hasLinkedTag ? 'pointer' : 'not-allowed' }}></span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Website Orders & Delivery Status Section */}
            <div className="account-section">
              <div className="section-title-row">
                <span className="section-label">MY TAG ORDERS &amp; LIVE TRACKING</span>
                <button
                  type="button"
                  onClick={fetchMyOrders}
                  disabled={loadingOrders}
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 8,
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: '#334155',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <RefreshCw size={12} /> {loadingOrders ? 'Syncing...' : 'Refresh Status'}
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
                            {ord.vehicleNo && (
                              <span style={{ fontSize: '0.74rem', background: '#E2E8F0', padding: '1px 6px', borderRadius: 6, color: '#1E293B' }}>
                                {ord.vehicleNo}
                              </span>
                            )}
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

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: '0.7rem', color: '#64748B' }}>
                            Ordered {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('en-IN') : ''}
                          </span>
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

            {/* Bottom Actions */}
            <div className="account-modal-footer" style={{ flexWrap: 'wrap' }}>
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
                <LogOut size={15} /> Sign Out
              </button>
            </div>

            {/* Delete Account Section */}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #E2E8F0' }}>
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
          );
        })() : (
          <div className="account-login-view">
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
          background: rgba(15, 23, 42, 0.7);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          z-index: 250;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }

        .account-modal-box {
          width: 100%;
          max-width: 520px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: var(--radius-xl);
          padding: 30px 26px;
          position: relative;
          box-shadow: 0 25px 60px rgba(15, 23, 42, 0.25);
          animation: modalAppear 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          max-height: 90vh;
          overflow-y: auto;
        }

        .account-close-btn {
          position: absolute;
          top: 16px;
          right: 20px;
          background: none;
          border: none;
          color: #64748B;
          font-size: 1.8rem;
          line-height: 1;
          cursor: pointer;
        }

        .account-dashboard-view {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .account-profile-header {
          display: flex;
          align-items: center;
          gap: 16px;
          padding-bottom: 18px;
          border-bottom: 1px solid #F1F5F9;
        }

        .profile-avatar {
          width: 54px;
          height: 54px;
          border-radius: 50%;
          background: linear-gradient(135deg, #FF2B85 0%, #7928CA 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #FFFFFF;
          box-shadow: 0 4px 12px rgba(255, 43, 133, 0.25);
        }

        .avatar-letter {
          font-size: 1.4rem;
          font-weight: 800;
        }

        .profile-info {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }

        .profile-name-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .profile-name-row h4 {
          margin: 0;
          font-size: 1.15rem;
          font-weight: 800;
          color: #0F172A;
        }

        .account-verified-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: #ECFDF5;
          color: #059669;
          font-size: 0.7rem;
          font-weight: 800;
          padding: 2px 7px;
          border-radius: 6px;
          border: 1px solid #A7F3D0;
        }

        .profile-meta-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .profile-phone {
          font-size: 0.86rem;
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
          font-size: 0.72rem;
          font-weight: 700;
        }

        .profile-email-text {
          font-size: 0.78rem;
          color: #64748B;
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
        }

        .section-label {
          font-size: 0.74rem;
          font-weight: 800;
          color: #64748B;
          letter-spacing: 0.5px;
        }

        .badge-active {
          background: #ECFDF5;
          color: #059669;
          font-size: 0.72rem;
          font-weight: 800;
          padding: 2px 8px;
          border-radius: 12px;
          border: 1px solid #A7F3D0;
        }

        .vehicle-tag-card {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 14px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .v-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .v-plate-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 800;
          font-size: 1rem;
          color: #0F172A;
        }

        .v-status-pill {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.72rem;
          font-weight: 800;
          color: #059669;
          background: #ECFDF5;
          padding: 3px 8px;
          border-radius: 12px;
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
          padding: 10px 14px;
        }

        .detail-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .detail-lbl {
          font-size: 0.7rem;
          color: #64748B;
          font-weight: 600;
        }

        .detail-val {
          font-size: 0.85rem;
          font-weight: 700;
          color: #0F172A;
        }

        .detail-val.highlight {
          color: #FF2B85;
        }

        .tag-controls-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-top: 6px;
        }

        .control-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 0.82rem;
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
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          padding-top: 10px;
        }

        .btn-order-more {
          flex: 1;
          padding: 9px 12px;
          font-size: 0.84rem;
          border-radius: 10px;
        }

        .btn-logout {
          background: #FFF1F2;
          color: #E11D48;
          border: 1px solid #FECDD3;
          padding: 9px 16px;
          border-radius: 10px;
          font-weight: 700;
          font-size: 0.84rem;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .btn-logout:hover {
          background: #E11D48;
          color: #FFFFFF;
        }

        .account-login-view {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 20px 10px;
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
          max-width: 360px;
        }

        .login-footer-note {
          font-size: 0.78rem;
          color: #94A3B8;
          margin-top: 16px;
        }

        @media (max-width: 520px) {
          .account-modal-box {
            padding: 20px 16px !important;
            border-radius: 20px !important;
          }
          .v-details-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
