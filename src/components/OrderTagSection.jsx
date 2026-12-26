import { API_BASE_URL, PAYMENT_API, PUBLIC_API, RAZORPAY_KEY_ID } from '../config/api';
import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, ShieldCheck, Truck, Lock, Receipt, CreditCard, CheckCircle2, AlertCircle, Loader2, FileDown, PackageX, X } from 'lucide-react';
import { usePricing } from '../context/PricingContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { isValidEmail, getEmailValidationError } from '../utils/validation';
import { downloadCarFrndInvoice } from '../utils/invoicePdf';
import confetti from 'canvas-confetti';

export default function OrderTagSection({ onOpenBill, onOpenTrackOrder }) {
  const { customer, token, isLoggedIn, openSignInModal, refreshCustomer } = useCustomerAuth();
  const [quantity, setQuantity] = useState(1);
  const [name, setName] = useState(() => customer?.name || '');
  const [phone, setPhone] = useState(() => customer?.phone || '');
  const [email, setEmail] = useState(() => customer?.email || '');
  const [address, setAddress] = useState('');

  useEffect(() => {
    if (!customer) return;
    setName((prev) => prev || customer.name || '');
    setPhone((prev) => prev || String(customer.phone || '').replace(/\D/g, '').slice(-10));
    setEmail((prev) => prev || customer.email || '');
  }, [customer]);
  const [orderConfirmed, setOrderConfirmed] = useState(false);
  const [latestOrder, setLatestOrder] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [stockPopupOpen, setStockPopupOpen] = useState(false);
  const [stockPopupData, setStockPopupData] = useState(null);
  const pendingOrderRef = useRef({ signature: '', orderData: null });
  const verifyInFlightRef = useRef(false);

  const { customerPrice, sectors, websiteOrdersConfig, calculateOrderPricing } = usePricing();

  const activeSector = React.useMemo(
    () => sectors.find((s) => s.code === 'WEB') || null,
    [sectors]
  );
  const calc = React.useMemo(
    () => calculateOrderPricing(activeSector, quantity),
    [calculateOrderPricing, activeSector, quantity]
  );
  const unitPrice = calc.unitPrice || customerPrice || 490;
  const totalPrice = calc.totalPayable;

  // Helper to ensure Razorpay SDK script is loaded
  const loadRazorpaySDK = () => {
    return new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // Check live dashboard toggle before starting checkout
    let latestCfg = websiteOrdersConfig;
    try {
      const cfgRes = await fetch(PUBLIC_API.websiteOrdersSettings, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json().catch(() => null);
        if (cfgJson?.settings || cfgJson) {
          latestCfg = cfgJson.settings || cfgJson;
        }
      }
    } catch {
      // Fallback cleanly to latest cached context value
    }

    if (latestCfg?.orders_enabled === false) {
      setStockPopupData(latestCfg);
      setStockPopupOpen(true);
      return;
    }

    if (!isLoggedIn || !token) {
      setErrorMessage('Please sign in with your mobile number first so your order and live delivery tracking stay linked to your account.');
      openSignInModal();
      return;
    }

    if (!address.trim() || address.trim().length < 10) {
      setErrorMessage('Please enter your complete shipping address (House/Flat No., Street, City, Pincode) for physical sticker delivery.');
      return;
    }

    if (!name.trim()) {
      setErrorMessage('Please enter your Full Name.');
      return;
    }
    if (/\d/.test(name.trim()) || !/^[A-Za-z][A-Za-z\s.'-]*$/.test(name.trim())) {
      setErrorMessage('Full Name must contain letters only (no numbers or symbols).');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number for dispatch updates.');
      return;
    }

    if (email.trim() && !isValidEmail(email.trim())) {
      setErrorMessage(getEmailValidationError(email.trim()));
      return;
    }

    setIsProcessing(true);

    try {
      const sdkLoaded = await loadRazorpaySDK();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error('Razorpay SDK failed to load. Please check your internet connection.');
      }

      const payloadSignature = `${totalPrice}|${quantity}|${cleanPhone.slice(-10)}|${address.trim()}`;
      let orderData =
        pendingOrderRef.current.signature === payloadSignature && pendingOrderRef.current.orderData
          ? pendingOrderRef.current.orderData
          : null;

      if (!orderData) {
        // 1. Create Razorpay Order on Backend (authoritative pricing & real Razorpay order ID)
        const createOrderRes = await fetch(PAYMENT_API.createOrder, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            amount: totalPrice,
            sectorId: activeSector?.id || null,
            sectorCode: 'WEB',
            phone: cleanPhone.slice(-10),
            quantity,
            name: name.trim(),
            email: email.trim(),
            address: address.trim()
          })
        });

        orderData = await createOrderRes.json().catch(() => ({}));
        if (createOrderRes.status === 403 && orderData.code === 'WEBSITE_ORDERS_DISABLED') {
          setStockPopupData(orderData.popup || latestCfg);
          setStockPopupOpen(true);
          setIsProcessing(false);
          return;
        }
        if (createOrderRes.status === 401) {
          openSignInModal();
          throw new Error(orderData.error || 'Please sign in with your mobile number before placing an order.');
        }
        if (!createOrderRes.ok || !orderData.orderId || !orderData.razorpayOrderCreated) {
          throw new Error(orderData.error || 'Failed to initialize Razorpay order. Please check gateway configuration.');
        }
        pendingOrderRef.current = { signature: payloadSignature, orderData };
      }

      // 2. Open Razorpay Checkout Modal
      const options = {
        key: orderData.keyId || RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'CarFrnd',
        description: `${quantity}x CarFrnd Smart QR Decal`,
        order_id: orderData.orderId,
        prefill: {
          name: name.trim(),
          contact: cleanPhone.slice(-10),
          email: email.trim() || undefined
        },
        notes: {
          sector: 'WEB',
          quantity: quantity.toString(),
          address: address.trim()
        },
        theme: {
          color: '#FF2B85'
        },
        handler: async function (response) {
          if (verifyInFlightRef.current) return;
          verifyInFlightRef.current = true;
          try {
            // 3. Cryptographically verify signature and save order idempotently in DB
            const verifyRes = await fetch(PAYMENT_API.verify, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                sectorId: activeSector?.id || null,
                sectorCode: 'WEB',
                name: name.trim(),
                phone: cleanPhone.slice(-10),
                email: email.trim(),
                quantity,
                totalPrice,
                address: address.trim()
              })
            });

            const verifyResult = await verifyRes.json().catch(() => ({}));
            if (verifyRes.ok && verifyResult.success && verifyResult.order) {
              pendingOrderRef.current = { signature: '', orderData: null };
              setLatestOrder(verifyResult.order);
              refreshCustomer();
              try {
                localStorage.setItem('carfrnd_last_order', JSON.stringify(verifyResult.order));
              } catch {}
              setOrderConfirmed(true);
              confetti({
                particleCount: 130,
                spread: 85,
                origin: { y: 0.5 }
              });
            } else {
              setErrorMessage(verifyResult.error || 'Payment signature verification failed.');
            }
          } catch (vErr) {
            console.error('Signature verification call failed:', vErr);
            setErrorMessage('Payment was charged, but confirmation timed out. Please retry verification or check Track Order.');
          } finally {
            verifyInFlightRef.current = false;
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: function () {
            setIsProcessing(false);
            setErrorMessage('Payment checkout was cancelled. No amount was charged — you can retry whenever ready.');
          }
        }
      };

      try {
        const rzpInstance = new window.Razorpay(options);
        rzpInstance.on('payment.failed', function (failResp) {
          pendingOrderRef.current = { signature: '', orderData: null };
          setIsProcessing(false);
          setErrorMessage(`Payment Failed: ${failResp.error?.description || 'Transaction was declined. Please retry.'}`);
        });
        rzpInstance.open();
      } catch (sdkErr) {
        pendingOrderRef.current = { signature: '', orderData: null };
        throw new Error(sdkErr?.message || 'Unable to open Razorpay Checkout window.');
      }
    } catch (err) {
      console.error('Order creation error:', err);
      setErrorMessage(err.message || 'Unable to open payment modal. Please try again.');
      setIsProcessing(false);
    }
  };

  return (
    <section id="order-tag" className="section-padding order-section">
      <div className="container">
        <div className="order-box glass-card">
          <div className="order-grid">
            {/* Left Side Product Details & Key Benefits */}
            <div className="order-preview-col">
              <div className="glass-pill">
                <Sparkles size={13} />
                <span>
                  CARFRND SMART TAG — ₹{unitPrice} (
                  {calc.gstEnabled
                    ? calc.gstInclusive
                      ? `INCL. ${calc.gstRate}% GST`
                      : `+${calc.gstRate}% GST`
                    : 'Final Price'}
                  )
                </span>
              </div>

              <h2 className="order-title">
                Get Your <br />
                <span className="magenta-gradient-text">CarFrnd Tag</span>
              </h2>

              <p className="order-subtitle">
                <strong>Your car's smart contact tag.</strong> Protect your personal phone number and receive alerts about your car. Delivered to your doorstep within 3–7 business days.
              </p>

              {/* Tag Value Highlights */}
              <div className="order-features-list">
                <div className="order-feature-item">
                  <div className="feat-icon-box">
                    <ShieldCheck size={20} color="#FF2B85" />
                  </div>
                  <div className="feat-content">
                    <h4>Your Phone Number Stays Private</h4>
                    <p>Callers reach you via masked phone forwarding. Your personal mobile number is never exposed.</p>
                  </div>
                </div>

                <div className="order-feature-item">
                  <div className="feat-icon-box">
                    <Truck size={20} color="#FF2B85" />
                  </div>
                  <div className="feat-content">
                    <h4>Doorstep Delivery</h4>
                    <p>Delivered to your doorstep within 3–7 business days.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Side Order Checkout Form */}
            <div className="order-form-col">
              {orderConfirmed ? (
                <div className="order-success-card">
                  <div className="success-icon">
                    <ShieldCheck size={48} color="#FF2B85" />
                  </div>
                  <h3>Order Confirmed! 🎉</h3>
                  <p className="success-txt">
                    Thank you <strong>{latestOrder?.name || name}</strong>! Your order for <strong>{latestOrder?.quantity || quantity}x CarFrnd Tag</strong> has been placed successfully. Scan your tag after delivery to activate and link it to your vehicle.
                  </p>
                  
                  {/* Razorpay Verified Badge */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    margin: '12px 0',
                    background: '#ECFDF5',
                    border: '1px solid #A7F3D0',
                    color: '#065F46',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: 600
                  }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span>Payment Verified via Razorpay: <code>{latestOrder?.paymentId || 'PAID'}</code></span>
                  </div>

                  <div className="tracking-box">
                    <span>Order ID: <code>{latestOrder?.orderId || 'CF-NEW'}</code></span>
                    {(latestOrder?.primarySerial || latestOrder?.serialNumber) && (
                      <span>
                        Tag Serial ID: <code>{(latestOrder?.serialNumbers || [latestOrder?.primarySerial || latestOrder?.serialNumber]).join(', ')}</code>
                      </span>
                    )}
                    <span>Total Paid: <strong>₹{latestOrder?.totalPrice ?? totalPrice}</strong></span>
                    <span>Tracking No: <code>{latestOrder?.trackingNumber || 'TRK-PENDING'}</code></span>
                    <span>Estimated Delivery: <strong>3–7 Business Days</strong></span>
                  </div>

                  <button
                    className="btn-primary"
                    style={{ width: '100%', marginTop: '8px', padding: '10px', fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    onClick={() => onOpenTrackOrder && onOpenTrackOrder(latestOrder?.orderId)}
                  >
                    <Truck size={15} /> Track Order Status
                  </button>

                  {latestOrder && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ width: '100%', marginTop: '6px', padding: '9px', fontSize: '0.84rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      onClick={() => downloadCarFrndInvoice(latestOrder)}
                    >
                      <FileDown size={15} color="#FF2B85" /> Download Invoice (PDF)
                    </button>
                  )}

                  <button className="btn-secondary" style={{ width: '100%', marginTop: '4px', fontSize: '0.82rem' }} onClick={() => setOrderConfirmed(false)}>
                    Place Another Order
                  </button>
                </div>
              ) : (
                <form onSubmit={handleOrderSubmit} noValidate className="order-checkout-form">
                  <h3 className="form-head-title">Shipping &amp; Contact Details</h3>
                  <p style={{ fontSize: '0.76rem', color: '#64748B', margin: '-6px 0 12px' }}>
                    Fields marked with <span className="req-star">*</span> are required for courier dispatch.
                  </p>

                  {!isLoggedIn && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        padding: '10px 12px',
                        background: '#FFF0F6',
                        border: '1px solid #FBCFE8',
                        borderRadius: 10,
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ fontSize: '0.78rem', color: '#9D174D', fontWeight: 700, lineHeight: 1.4 }}>
                        Sign in via Mobile OTP required to place orders &amp; track delivery in your account.
                      </div>
                      <button
                        type="button"
                        onClick={openSignInModal}
                        style={{
                          background: '#FF2B85',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: 8,
                          padding: '6px 12px',
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Sign In Now
                      </button>
                    </div>
                  )}

                  {errorMessage && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      background: '#FEF2F2',
                      border: '1px solid #FECACA',
                      color: '#991B1B',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      marginBottom: '12px'
                    }}>
                      <AlertCircle size={16} color="#DC2626" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <div className="form-group">
                    <label>Full Name <span className="req-star">*</span> <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 500 }}>(Letters only)</span></label>
                    <input
                      type="text"
                      placeholder="Enter your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value.replace(/[^A-Za-z\s.'-]/g, ''))}
                      disabled={isProcessing}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Mobile Number <span className="req-star">*</span> <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 500 }}>(10 Digits)</span></label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      disabled={isProcessing}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Email Address <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 500 }}>(Optional — For Receipt &amp; Tracking)</span></label>
                    <input
                      type="email"
                      placeholder="you@example.com (optional)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value.replace(/\s/g, ''))}
                      disabled={isProcessing}
                    />
                  </div>

                  <div className="form-group">
                    <label>Shipping Address <span className="req-star">*</span></label>
                    <textarea
                      rows={2}
                      placeholder="House/Flat No., Street, Landmark, City, State, Pincode"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      disabled={isProcessing}
                      required
                    />
                  </div>

                  {/* Quantity & Total Price Section */}
                  <div className="checkout-pricing-card">
                    <div className="pricing-main-row">
                      <div className="qty-control-wrapper">
                        <span className="qty-label">Qty:</span>
                        <div className="qty-picker">
                          <button type="button" disabled={isProcessing} onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity">−</button>
                          <span className="qty-val">{quantity}</span>
                          <button type="button" disabled={isProcessing} onClick={() => setQuantity(quantity + 1)} aria-label="Increase quantity">+</button>
                        </div>
                      </div>

                      <div className="price-stack">
                        {calc.mrp > calc.unitPrice && (
                          <span className="strike-price">₹{calc.mrpTotal}</span>
                        )}
                        <span className="total-price">₹{totalPrice}</span>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        marginTop: '8px',
                        paddingTop: '8px',
                        borderTop: '1px dashed rgba(148,163,184,0.35)',
                        fontSize: '0.76rem',
                        color: '#475569',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{quantity} × ₹{calc.unitPrice} (CarFrnd Tag)</span>
                        <strong>₹{calc.baseSubtotal}</strong>
                      </div>
                      {calc.discountAmount > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
                          <span>Bulk Discount ({calc.bulkDiscountPercent}% off {calc.bulkDiscountQty}+)</span>
                          <strong>−₹{calc.discountAmount}</strong>
                        </div>
                      )}
                      {calc.gstEnabled && calc.gstRate > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>
                            {calc.gstInclusive
                              ? `Included GST (${calc.gstRate}%)`
                              : `GST (${calc.gstRate}%)`}
                          </span>
                          <strong>
                            {calc.gstInclusive ? `₹${calc.gstAmount}` : `+₹${calc.gstAmount}`}
                          </strong>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{calc.deliveryFee === 0 ? 'Delivery' : 'Delivery Charges'}</span>
                        <strong style={{ color: calc.deliveryFee === 0 ? '#059669' : '#0F172A' }}>
                          {calc.deliveryFee === 0 ? 'FREE Delivery' : `₹${calc.deliveryFee}`}
                        </strong>
                      </div>
                      {calc.totalSavings > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#FF2B85', fontWeight: 700 }}>
                          <span>Total Savings vs MRP</span>
                          <span>₹{calc.totalSavings}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: '#0F172A', paddingTop: 4, borderTop: '1px solid #E2E8F0' }}>
                        <span>Final Payable Amount</span>
                        <span>₹{totalPrice}</span>
                      </div>
                    </div>

                    <div className="shipping-benefit-tag" style={{ marginTop: '6px' }}>
                      <span className="green-dot"></span>
                      <span>
                        {calc.gstEnabled
                          ? calc.gstInclusive
                            ? `INCL. ${calc.gstRate}% GST`
                            : `BASE + ${calc.gstRate}% GST`
                          : 'FINAL PRICE • NO ADDITIONAL CHARGES'}
                      </span>
                    </div>
                  </div>

                  <button type="submit" disabled={isProcessing} className="btn-primary full-w order-submit-btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                    {isProcessing ? (
                      <>
                        <Loader2 size={16} className="spin" style={{ animation: 'spin 1s linear infinite' }} />
                        <span>Opening Razorpay Secure Gateway...</span>
                      </>
                    ) : !isLoggedIn ? (
                      <>
                        <Lock size={16} /> Sign In &amp; Pay ₹{totalPrice}
                      </>
                    ) : (
                      <>
                        <Lock size={16} /> Pay ₹{totalPrice} &amp; Place Order
                      </>
                    )}
                  </button>

                  <div style={{
                    textAlign: 'center',
                    marginTop: '8px',
                    fontSize: '0.76rem',
                    color: '#64748B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}>
                    <ShieldCheck size={14} color="#059669" />
                    <span>Secure payments powered by Razorpay – UPI, Cards &amp; NetBanking.</span>
                  </div>

                  <div className="trust-footer-row">
                    <div className="t-item">
                      <Truck size={14} color="#FF2B85" />
                      <span>3–7 Business Days Delivery</span>
                    </div>
                    <span className="t-sep">•</span>
                    <div className="t-item">
                      <ShieldCheck size={14} color="#FF2B85" />
                      <span>Your Phone Number Stays Private</span>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Out of Stock / Website Orders Paused Popup Modal */}
      {stockPopupOpen && (
        <div
          className="stock-popup-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-popup-title"
          onClick={() => setStockPopupOpen(false)}
        >
          <div className="stock-popup-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="stock-popup-close"
              onClick={() => setStockPopupOpen(false)}
              aria-label="Close"
            >
              <X size={17} />
            </button>

            <div className="stock-popup-icon">
              <PackageX size={30} />
            </div>

            {(stockPopupData?.popup_badge || websiteOrdersConfig?.popup_badge) && (
              <span className="stock-popup-badge">
                {stockPopupData?.popup_badge || websiteOrdersConfig?.popup_badge || 'TEMPORARILY UNAVAILABLE'}
              </span>
            )}

            <h3 id="stock-popup-title" className="stock-popup-title">
              {stockPopupData?.popup_title || websiteOrdersConfig?.popup_title || 'Currently Out of Stock'}
            </h3>

            <p className="stock-popup-msg">
              {stockPopupData?.popup_message ||
                websiteOrdersConfig?.popup_message ||
                'Sorry! We are currently out of stock for CarFrnd Smart Tags due to high demand. Please check back soon.'}
            </p>

            {(stockPopupData?.popup_note || websiteOrdersConfig?.popup_note) && (
              <div className="stock-popup-note">
                <ShieldCheck size={16} color="#059669" style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{stockPopupData?.popup_note || websiteOrdersConfig?.popup_note}</span>
              </div>
            )}

            <button
              type="button"
              className="btn-primary full-w"
              style={{ padding: '12px 18px', borderRadius: 12, fontWeight: 800, fontSize: '0.94rem' }}
              onClick={() => setStockPopupOpen(false)}
            >
              {stockPopupData?.cta_text || websiteOrdersConfig?.cta_text || 'Got It'}
            </button>
          </div>
        </div>
      )}

      <style>{`
        .stock-popup-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.58);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          z-index: 320;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          animation: stockFadeIn 0.18s ease-out;
        }
        @keyframes stockFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .stock-popup-card {
          width: 100%;
          max-width: 420px;
          background: #FFFFFF;
          border-radius: 22px;
          border: 1px solid #E2E8F0;
          padding: 28px 24px 22px;
          text-align: center;
          position: relative;
          box-shadow: 0 24px 55px rgba(15, 23, 42, 0.25);
        }
        .stock-popup-close {
          position: absolute;
          top: 14px;
          right: 14px;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          border: 1px solid #E2E8F0;
          background: #F8FAFC;
          color: #475569;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .stock-popup-close:hover {
          background: #E2E8F0;
          color: #0F172A;
        }
        .stock-popup-icon {
          width: 60px;
          height: 60px;
          border-radius: 18px;
          background: #FFF1F2;
          border: 1px solid #FECDD3;
          color: #E11D48;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 14px;
        }
        .stock-popup-badge {
          display: inline-block;
          font-size: 0.68rem;
          font-weight: 800;
          letter-spacing: 0.06em;
          color: #BE123C;
          background: #FFF1F2;
          border: 1px solid #FECDD3;
          padding: 3px 11px;
          border-radius: 999px;
          margin-bottom: 10px;
        }
        .stock-popup-title {
          margin: 0 0 8px;
          font-size: 1.28rem;
          font-weight: 800;
          color: #0F172A;
        }
        .stock-popup-msg {
          margin: 0 0 14px;
          font-size: 0.9rem;
          color: #475569;
          line-height: 1.55;
        }
        .stock-popup-note {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          text-align: left;
          padding: 10px 12px;
          border-radius: 12px;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          color: #334155;
          font-size: 0.8rem;
          line-height: 1.45;
          margin-bottom: 16px;
        }
        section.order-section {
          background: #F8FAFC;
          padding-top: 14px;
          padding-bottom: 24px;
        }

        .order-box {
          padding: 38px;
          border-radius: var(--radius-xl);
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          box-shadow: 0 8px 25px rgba(15, 23, 42, 0.04);
        }

        .order-grid {
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          gap: 40px;
          align-items: center;
        }

        .order-title {
          font-size: 2.3rem;
          font-weight: 900;
          margin: 14px 0 14px 0;
          line-height: 1.2;
          color: #0F172A;
        }

        .order-subtitle {
          font-size: 0.98rem;
          color: #64748B;
          margin-bottom: 20px;
          line-height: 1.55;
        }

        .order-features-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
          margin-top: 24px;
        }

        .order-feature-item {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          padding: 14px 16px;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          transition: all 0.2s ease;
        }

        .order-feature-item:hover {
          background: #FFF1F7;
          border-color: rgba(255, 43, 133, 0.3);
        }

        .feat-icon-box {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: #FFFFFF;
          border: 1px solid #FBCFE8;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 2px 6px rgba(255, 43, 133, 0.08);
        }

        .feat-content h4 {
          font-size: 0.94rem;
          font-weight: 800;
          color: #0F172A;
          margin: 0 0 3px 0;
        }

        .feat-content p {
          font-size: 0.82rem;
          color: #64748B;
          margin: 0;
          line-height: 1.45;
        }

        .req-star {
          color: var(--magenta);
          font-weight: 800;
        }

        /* Order Form */
        .order-checkout-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: var(--radius-lg);
          padding: 22px;
        }

        .form-head-title {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 2px;
        }

        .order-checkout-form label {
          font-size: 0.78rem;
          font-weight: 700;
          color: #334155;
          margin-bottom: 3px;
          display: block;
        }

        .order-checkout-form input, .order-checkout-form textarea {
          background: #FFFFFF;
          border: 1px solid #CBD5E1;
          border-radius: 8px;
          padding: 9px 12px;
          color: #0F172A;
          font-size: 0.88rem;
          outline: none;
          width: 100%;
        }

        .order-checkout-form input:focus, .order-checkout-form textarea:focus {
          border-color: var(--magenta);
        }

        .checkout-pricing-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          padding: 12px 14px;
          margin: 6px 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .pricing-main-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .qty-control-wrapper {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .qty-label {
          font-size: 0.8rem;
          font-weight: 700;
          color: #64748B;
        }

        .qty-picker {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #F8FAFC;
          border: 1px solid #CBD5E1;
          border-radius: 8px;
          padding: 3px 8px;
        }

        .qty-picker button {
          background: none;
          border: none;
          color: var(--magenta);
          font-size: 1.15rem;
          font-weight: 800;
          cursor: pointer;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 4px;
          transition: background 0.15s;
        }

        .qty-picker button:hover {
          background: #FCE7F3;
        }

        .qty-val {
          font-weight: 800;
          color: #0F172A;
          font-size: 0.95rem;
          min-width: 16px;
          text-align: center;
        }

        .price-stack {
          display: flex;
          align-items: baseline;
          gap: 8px;
        }

        .strike-price {
          font-size: 0.86rem;
          color: #94A3B8;
          text-decoration: line-through;
        }

        .total-price {
          font-family: var(--font-heading);
          font-size: 1.4rem;
          font-weight: 900;
          color: #0F172A;
        }

        .shipping-benefit-tag {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background: #ECFDF5;
          border: 1px solid #D1FAE5;
          color: #059669;
          font-size: 0.7rem;
          font-weight: 800;
          letter-spacing: 0.03em;
          padding: 5px 10px;
          border-radius: 6px;
          text-align: center;
        }

        .green-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #10B981;
          flex-shrink: 0;
        }

        .order-submit-btn {
          margin-top: 4px;
          font-size: 1rem;
          padding: 14px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-weight: 800;
          box-shadow: 0 4px 16px rgba(255, 43, 133, 0.35);
        }

        .trust-footer-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          font-size: 0.76rem;
          color: #64748B;
          margin-top: 8px;
          flex-wrap: wrap;
          text-align: center;
        }

        .t-item {
          display: flex;
          align-items: center;
          gap: 5px;
          white-space: nowrap;
          font-weight: 600;
        }

        .t-sep {
          color: #CBD5E1;
        }

        .order-success-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 12px;
          padding: 20px 14px;
        }

        .tracking-box {
          background: var(--magenta-light);
          border: 1px solid var(--magenta-border);
          border-radius: 10px;
          padding: 12px;
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 0.84rem;
          color: #0F172A;
        }

        @media (max-width: 900px) {
          section.order-section {
            background: #FFFFFF;
            padding-top: 24px;
            padding-bottom: 48px;
          }
          .order-box {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            border-radius: 0 !important;
          }
          .order-box:hover {
            transform: none !important;
            box-shadow: none !important;
            border-color: transparent !important;
          }
          .order-grid {
            grid-template-columns: 1fr;
            gap: 28px;
          }
          .order-title {
            font-size: 1.85rem;
            margin-top: 10px;
          }
          .order-checkout-form {
            background: transparent !important;
            border: none !important;
            padding: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            gap: 16px;
          }
          .order-checkout-form input,
          .order-checkout-form textarea {
            background: #F8FAFC;
            border: 1px solid #CBD5E1;
            border-radius: 10px;
            padding: 11px 14px;
            font-size: 0.92rem;
          }
          .order-checkout-form input:focus,
          .order-checkout-form textarea:focus {
            background: #FFFFFF;
            border-color: var(--magenta);
            box-shadow: 0 0 0 3px rgba(255, 43, 133, 0.12);
          }
          .checkout-pricing-card {
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            border-radius: 14px;
            padding: 14px;
            margin: 6px 0;
          }
          .qty-picker {
            background: #FFFFFF;
          }
          .trust-footer-row {
            gap: 8px;
            font-size: 0.74rem;
            margin-top: 10px;
          }
        }

        @media (max-width: 420px) {
          .trust-footer-row {
            flex-direction: column;
            gap: 4px;
          }
          .t-sep {
            display: none;
          }
        }
      `}</style>
    </section>
  );
}
