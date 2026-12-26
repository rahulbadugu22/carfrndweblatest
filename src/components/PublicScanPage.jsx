import React, { useState, useEffect } from 'react';
import { 
  Car, 
  ShieldCheck, 
  ShieldAlert, 
  PhoneCall, 
  MessageSquare, 
  AlertTriangle, 
  Sparkles, 
  Bell, 
  Truck, 
  CheckCircle2, 
  ArrowLeft, 
  RefreshCw, 
  Send, 
  Lock, 
  AlertCircle,
  ChevronRight,
  KeyRound,
  ShieldQuestion,
  Clock,
  Smartphone,
  Hand,
  Users
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { PUBLIC_API } from '../config/api';

const ICON_MAP = {
  Car: Car,
  ShieldAlert: ShieldAlert,
  Sparkles: Sparkles,
  Bell: Bell,
  AlertTriangle: AlertTriangle,
  Truck: Truck,
  MessageSquare: MessageSquare
};

function IndiaFlagIcon() {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ borderRadius: 3, flexShrink: 0, display: 'block', border: '1px solid #E2E8F0' }}>
      <rect width="20" height="4.67" fill="#FF9933" />
      <rect y="4.67" width="20" height="4.67" fill="#FFFFFF" />
      <rect y="9.33" width="20" height="4.67" fill="#138808" />
      <circle cx="10" cy="7" r="1.5" stroke="#000080" strokeWidth="0.6" fill="none" />
      <circle cx="10" cy="7" r="0.35" fill="#000080" />
    </svg>
  );
}

export default function PublicScanPage({ token, onNavigate }) {
  // Extract token from prop or URL
  const effectiveToken = token || (() => {
    const p = window.location.pathname;
    const match = p.match(/^\/(?:qr|q|scan)\/(.+)$/i);
    if (match && match[1]) return decodeURIComponent(match[1]);
    const params = new URLSearchParams(window.location.search);
    return params.get('sticker') || params.get('tag') || params.get('token') || params.get('v') || 'CFD-BLR-000001';
  })();

  const [loading, setLoading] = useState(true);
  const [tagData, setTagData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Plate Verification Gate State
  const [isVerified, setIsVerified] = useState(false);
  const [last4Input, setLast4Input] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifiedVehicle, setVerifiedVehicle] = useState(null);

  // UI Tabs: 'message' | 'call'
  const [activeTab, setActiveTab] = useState('message');
  
  // Alert Form State
  const [dynamicReasons, setDynamicReasons] = useState([]);
  const [selectedReason, setSelectedReason] = useState(null);
  const [customNote, setCustomNote] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [submittingAlert, setSubmittingAlert] = useState(false);
  const [alertSubmitted, setAlertSubmitted] = useState(false);
  const [alertError, setAlertError] = useState('');
  const [loadingReasons, setLoadingReasons] = useState(false);
  const [lastDispatchedAlert, setLastDispatchedAlert] = useState(null);

  // Masked Voice Call Flow State (Exotel)
  const [callerPhone, setCallerPhone] = useState('');
  const [callState, setCallState] = useState('idle'); // 'idle' | 'initiating' | 'ringing' | 'connected' | 'ended' | 'failed'
  const [callData, setCallData] = useState(null);
  const [callError, setCallError] = useState('');

  useEffect(() => {
    setIsVerified(false);
    setLast4Input('');
    setVerifyError('');
    setVerifiedVehicle(null);
    setAlertSubmitted(false);
    setCallState('idle');

    if (!effectiveToken) {
      setErrorMsg('No CarFrnd QR tag token provided in URL.');
      setLoading(false);
      return;
    }

    const fetchTagData = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetch(PUBLIC_API.scanTag(effectiveToken));
        const data = await res.json();
        
        if (data) {
          setTagData(data);
          
          // If tag is not activated, keep tagData so user can see status card or click to activate
          if (
            !data.valid &&
            (data.status === 'ASSIGNED' ||
              data.status === 'UNASSIGNED' ||
              data.status === 'pending_registration' ||
              data.requires_registration)
          ) {
            return;
          }

          if (data.valid && data.status === 'ACTIVATED') {
            if (data.reasons && data.reasons.length > 0) {
              const activeReasons = data.reasons.filter((r) => r.is_active !== false);
              setDynamicReasons(activeReasons);
              if (activeReasons.length > 0) setSelectedReason(activeReasons[0]);
            }
          } else if (data.status === 'active' && data.accessible) {
            // Active tag from dashboard API (zero PII exposed) — supports Call + dynamic Dashboard SMS Alert reasons
            setIsVerified(true);
            setActiveTab(data.call_forwarding_enabled === false && data.towing_alerts_enabled !== false ? 'message' : 'call');
            if (Array.isArray(data.reasons) && data.reasons.length > 0) {
              const activeReasons = data.reasons.filter((r) => r.is_active !== false);
              setDynamicReasons(activeReasons);
              if (activeReasons.length > 0) setSelectedReason(activeReasons[0]);
            } else {
              setLoadingReasons(true);
              fetch(`${PUBLIC_API.parkingReasons}?active=true`)
                .then((r) => r.json())
                .then((json) => {
                  const list = (json?.reasons || []).filter((r) => r.is_active !== false);
                  setDynamicReasons(list);
                  if (list.length > 0) setSelectedReason(list[0]);
                })
                .catch(() => {})
                .finally(() => setLoadingReasons(false));
            }
          } else {
            setErrorMsg(data.message || data.error || 'This CarFrnd Tag is not currently active.');
          }
        }
      } catch (err) {
        console.error('Scan fetch error:', err);
        setErrorMsg('Unable to connect to CarFrnd server. Please verify your internet connection.');
      } finally {
        setLoading(false);
      }
    };

    fetchTagData();
  }, [effectiveToken]);

  useEffect(() => {
    if (
      !loading &&
      tagData &&
      !tagData.valid &&
      (tagData.status === 'ASSIGNED' ||
        tagData.status === 'UNASSIGNED' ||
        tagData.status === 'pending_registration' ||
        tagData.requires_registration)
    ) {
      const targetTag = tagData.serialNumber || tagData.sticker_id || effectiveToken;
      const timer = setTimeout(() => {
        if (onNavigate) onNavigate('activate-tag', { tag: targetTag });
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [loading, tagData, effectiveToken]);

  // Handle Last 4 Digits Verification
  const handleVerifyPlate = async (e, digitsOverride) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const clean = (digitsOverride !== undefined ? digitsOverride : last4Input).toString().trim().toUpperCase();
    if (!clean || clean.length < 3) {
      setVerifyError('Please enter the last 4 digits from the vehicle number plate.');
      return;
    }

    if (verifying) return;

    setVerifying(true);
    setVerifyError('');

    try {
      const res = await fetch(PUBLIC_API.verifyPlate(effectiveToken), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ last4: clean })
      });

      const data = await res.json();
      if (res.ok && data.verified) {
        setIsVerified(true);
        setVerifiedVehicle(data.vehicle);
        if (data.reasons && data.reasons.length > 0) {
          setDynamicReasons(data.reasons);
          setSelectedReason(data.reasons[0]);
        }
      } else {
        setVerifyError(data.error || "Incorrect digits! The entered digits do not match the vehicle's registration plate.");
      }
    } catch (err) {
      console.error('Plate verification error:', err);
      setVerifyError('Failed to verify vehicle digits. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  // Ensure latest dynamic reasons are loaded whenever user opens SMS Alert view
  const openSmsAlertView = async () => {
    setAlertError('');
    setCallError('');
    if (!senderPhone && callerPhone) {
      setSenderPhone(callerPhone);
    }
    setActiveTab('message');
    if (dynamicReasons.length === 0) {
      setLoadingReasons(true);
      try {
        const res = await fetch(`${PUBLIC_API.parkingReasons}?active=true`);
        const json = await res.json().catch(() => ({}));
        const list = (json?.reasons || []).filter((r) => r.is_active !== false);
        setDynamicReasons(list);
        if (list.length > 0 && !selectedReason) setSelectedReason(list[0]);
      } catch {
        // handled silently with fallback
      } finally {
        setLoadingReasons(false);
      }
    }
  };

  // Handle Alert Dispatch
  const handleSendAlert = async (e) => {
    e.preventDefault();
    setAlertError('');
    if (!selectedReason && !customNote.trim()) {
      setAlertError('Please select a parking alert reason or add a brief note.');
      return;
    }

    setSubmittingAlert(true);
    try {
      const cleanSenderDigits = senderPhone.trim().replace(/\D/g, '').slice(-10);
      const payload = {
        token: effectiveToken,
        stickerId: tagData?.sticker_id || effectiveToken,
        secureToken: tagData?.secureToken || effectiveToken,
        serialNumber: tagData?.serialNumber || tagData?.sticker_id || effectiveToken,
        vehicleNo: verifiedVehicle?.regNumber || tagData?.vehicle?.maskedReg || '',
        reasonCode: selectedReason?.code || 'CUSTOM_ALERT',
        reasonTitle: selectedReason?.title || 'Parking Alert',
        customMessage: customNote.trim(),
        senderPhone: cleanSenderDigits
      };

      const res = await fetch(PUBLIC_API.createAlert, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json().catch(() => ({}));
      if (res.ok && result.success) {
        setAlertSubmitted(true);
        setLastDispatchedAlert(result.alert);
        confetti({
          particleCount: 120,
          spread: 80,
          origin: { y: 0.6 }
        });
      } else {
        setAlertError(result.error || 'Failed to dispatch SMS alert. Please try again.');
      }
    } catch (err) {
      console.error('Alert submit error:', err);
      setAlertError('Network error sending SMS alert. Please check your connection and try again.');
    } finally {
      setSubmittingAlert(false);
    }
  };

  const handleResetAlert = () => {
    setAlertSubmitted(false);
    setAlertError('');
    setCustomNote('');
  };

  // Initiate Private Masked Voice Call via Exotel
  const handleInitiateCall = async (e) => {
    if (e) e.preventDefault();
    const clean = callerPhone.trim().replace(/\D/g, '');
    if (clean.length < 10) {
      setCallError('Please enter a valid 10-digit mobile number so the voice bridge can call your phone.');
      return;
    }

    setCallState('initiating');
    setCallError('');

    try {
      const isCallOnlyApi = Boolean(tagData?.call_only && !tagData?.valid);
      const endpoint = isCallOnlyApi ? PUBLIC_API.callSticker(effectiveToken) : PUBLIC_API.connectMaskedCall;
      const payload = isCallOnlyApi
        ? { caller_phone: clean.slice(-10) }
        : {
            token: effectiveToken,
            secureToken: tagData?.secureToken || effectiveToken,
            serialNumber: tagData?.serialNumber || effectiveToken,
            callerPhone: clean.slice(-10),
            reason: selectedReason?.title || customNote.trim() || 'Parking Assistance'
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.ok && (data.success || data.ok)) {
        if (data.call) {
          setCallData({
            callSid: data.call.call_sid,
            mode: data.call.mode,
            message: data.call.message,
            timeLimitSeconds: data.call.time_limit_seconds || data.timeLimitSeconds || 90,
            isSandbox: data.call.mode === 'sandbox'
          });
          setCallState('ringing');
        } else {
          setCallData(data);
          setCallState('ringing');
        }
        confetti({
          particleCount: 90,
          spread: 70,
          origin: { y: 0.6 }
        });
      } else {
        setCallError(data.error || 'Unable to establish masked call. Please try again or send an SMS alert.');
        setCallState('idle');
      }
    } catch (err) {
      console.error('Call initiation error:', err);
      setCallError('Network connection issue. Please verify your connection.');
      setCallState('idle');
    }
  };

  // Poll Exotel Call Status
  useEffect(() => {
    if (!callData?.callSid || callData?.isSandbox || (callState !== 'ringing' && callState !== 'connected')) {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await fetch(PUBLIC_API.callStatus(callData.callSid));
        if (res.ok) {
          const statusResult = await res.json();
          if (statusResult.status === 'in-progress') {
            setCallState('connected');
          } else if (statusResult.status === 'completed') {
            setCallState('ended');
          } else if (['failed', 'busy', 'no-answer', 'canceled'].includes(statusResult.status)) {
            setCallState('failed');
          }
        }
      } catch (err) {
        console.warn('Call status check error:', err);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [callData?.callSid, callState]);

  const handleResetCall = () => {
    setCallState('idle');
    setCallError('');
    setCallData(null);
  };


  return (
    <div className="public-scan-container">
      {/* Top Navbar */}
      <header className="scan-navbar">
        <div className="container scan-nav-inner">
          <button className="scan-back-btn" onClick={() => onNavigate('home')}>
            <ArrowLeft size={18} />
            <span>CarFrnd Home</span>
          </button>

          <div className="scan-brand-pill">
            <ShieldCheck size={16} color="#FF2B85" />
            <span>Smart Vehicle Decal</span>
          </div>
        </div>
      </header>

      <main className="container scan-main-content">
        {/* 1. Loading View */}
        {loading && (
          <div className="scan-status-card glass-card text-center">
            <div className="scan-pulse-icon">
              <RefreshCw size={36} className="spin-slow" color="#FF2B85" />
            </div>
            <h3>Reading CarFrnd Tag...</h3>
            <p className="scan-hint-text">Connecting to vehicle safety network.</p>
          </div>
        )}

        {/* 2. Unassigned Tag: Automatic Redirect / One-Tap Activation */}
        {!loading &&
          tagData &&
          !tagData.valid &&
          (tagData.status === 'ASSIGNED' ||
            tagData.status === 'UNASSIGNED' ||
            tagData.status === 'pending_registration' ||
            tagData.requires_registration) && (
          <div className="scan-status-card glass-card text-center">
            <div className="scan-badge-warn">
              <Sparkles size={48} color="#FF2B85" />
            </div>
            <h2>New CarFrnd Tag Detected!</h2>
            {tagData.sector?.name && (
              <div style={{ margin: '8px auto 12px', display: 'inline-block', padding: '4px 12px', borderRadius: 999, background: '#EFF6FF', color: '#1D4ED8', fontWeight: 700, fontSize: '0.82rem' }}>
                Sector: {tagData.sector.name} ({tagData.sector.code})
              </div>
            )}
            <p className="scan-tag-code-text">Serial: <strong>{tagData.serialNumber || tagData.sticker_id || effectiveToken}</strong></p>
            <p className="scan-sub-explain">
              This tag has not been registered yet. Redirecting you to the self-activation setup...
            </p>
            <div style={{ marginTop: '24px' }}>
              <button 
                className="btn-primary full-w"
                onClick={() => onNavigate('activate-tag', { tag: tagData.serialNumber || tagData.sticker_id || effectiveToken })}
              >
                Proceed to Tag Activation <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}

        {/* 3. Error / Inactive View */}
        {!loading &&
          errorMsg &&
          !tagData?.valid &&
          tagData?.status !== 'active' &&
          tagData?.status !== 'ASSIGNED' &&
          tagData?.status !== 'UNASSIGNED' &&
          tagData?.status !== 'pending_registration' &&
          !tagData?.requires_registration && (
          <div className="scan-status-card glass-card text-center">
            <div className="scan-badge-err">
              <AlertTriangle size={44} color="#EF4444" />
            </div>
            <h2>Tag Inactive or Not Found</h2>
            <p className="scan-sub-explain">{errorMsg}</p>
            <button className="btn-secondary" onClick={() => onNavigate('home')} style={{ marginTop: '20px' }}>
              Back to Home
            </button>
          </div>
        )}

        {/* 4. Activated Tag: Gate 1 - Anti-Prank Plate Verification */}
        {!loading && tagData && tagData.valid && !isVerified && (
          <div className="verification-gate-card glass-card">
            <div className="gate-header text-center">
              <div className="gate-icon-badge">
                <ShieldQuestion size={44} color="#FF2B85" />
              </div>
              <h3>Vehicle Safety Verification</h3>
              <p className="gate-subtext">
                To ensure you are physically near the vehicle and prevent accidental alerts, please enter the <strong>last 4 digits</strong> of the vehicle's registration plate:
              </p>
            </div>

            {/* Teaser Plate */}
            <div className="teaser-plate-wrap">
              <div className="teaser-plate">
                <div className="teaser-ind">IND</div>
                <div className="teaser-chars">
                  {tagData.vehicle?.platePrefix || 'KA ** ** '}
                  <span className="teaser-unknown">[ ? ? ? ? ]</span>
                </div>
              </div>
              <div className="teaser-meta">
                <span>{tagData.vehicle?.makeModel || 'Registered Vehicle'}</span>
                {tagData.vehicle?.color && <span> • {tagData.vehicle?.color}</span>}
              </div>
            </div>

            {/* Verification Form */}
            <form onSubmit={handleVerifyPlate} className="verify-form" noValidate>
              <div className="verify-input-group">
                <label className="verify-label">Enter Last 4 Digits of Plate</label>
                <div className="verify-input-wrap">
                  <KeyRound size={20} className="input-key-icon" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="e.g. 9876"
                    className="verify-input"
                    value={last4Input}
                    autoComplete="off"
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                      setLast4Input(val);
                      setVerifyError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleVerifyPlate(e);
                      }
                    }}
                    autoFocus
                    required
                  />
                </div>
                <span className="input-hint-small">Look at the car's physical license plate on the front or rear bumper.</span>
              </div>

              {verifyError && (
                <div className="verify-error-box">
                  <AlertCircle size={16} />
                  <span>{verifyError}</span>
                </div>
              )}

              <button 
                type="submit" 
                className="btn-primary full-w verify-submit-btn"
                disabled={verifying}
              >
                {verifying ? (
                  <>
                    <RefreshCw size={18} className="spin-slow" />
                    <span>Verifying Vehicle Plate...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={18} />
                    <span>Verify Plate & Open Options</span>
                  </>
                )}
              </button>

              <div className="no-signin-reassurance text-center">
                <Lock size={13} color="#64748B" />
                <span>No sign-in or account required for bystanders.</span>
              </div>
            </form>
          </div>
        )}

        {/* 5. Activated Tag: Gate 2 - Unlocked Assistance Dashboard */}
        {!loading && tagData && (tagData.valid || (tagData.status === 'active' && tagData.accessible)) && isVerified && (
          <div className={`scan-active-layout ${tagData.call_only ? 'scan-simple-mode' : ''}`}>
            {/* Vehicle Plate Unlocked Card (shown only for multi-option alert tags, omitted on clean call-only view) */}
            {!tagData.call_only && (
              <div className="vehicle-plate-card glass-card">
                <div className="plate-top-row">
                  <span className="secure-badge">
                    <CheckCircle2 size={14} color="#10B981" />
                    <span>Plate Verified Near Vehicle</span>
                  </span>
                  <span className="live-pulse-badge">
                    <span className="green-dot"></span> Owner Online
                  </span>
                </div>

                {/* Verified High-Contrast Indian License Plate */}
                <div className="license-plate-display">
                  <div className="plate-ind-strip">
                    <span className="ind-text">IND</span>
                    <div className="ind-chakra-dot"></div>
                  </div>
                  <div className="plate-number-box">
                    {verifiedVehicle?.maskedReg || verifiedVehicle?.regNumber || tagData.vehicle?.maskedReg || `TAG #${tagData.sticker_id || effectiveToken}`}
                  </div>
                </div>

                <div className="vehicle-meta-info">
                  <span className="veh-model">{verifiedVehicle?.makeModel || tagData.vehicle?.makeModel || 'CarFrnd Protected Vehicle'}</span>
                  <span className="veh-color">• {verifiedVehicle?.color || tagData.vehicle?.color || 'Privacy Protected'}</span>
                </div>

                {/* Privacy Shield Reassurance Banner */}
                <div className="privacy-reassurance-banner">
                  <Lock size={15} color="#059669" />
                  <span>
                    <strong>100% Confidential:</strong> Your phone number and the car owner's number stay private. All notifications are routed anonymously.
                  </span>
                </div>
              </div>
            )}

            {/* Action Mode Switcher (Message vs Call) */}
            {!tagData.call_only && (
              <div className="action-mode-switcher">
                <button 
                  type="button"
                  className={`mode-btn ${activeTab === 'message' ? 'active' : ''}`}
                  onClick={() => setActiveTab('message')}
                >
                  <MessageSquare size={18} />
                  <span>Send Alert Message</span>
                </button>

                <button 
                  type="button"
                  className={`mode-btn ${activeTab === 'call' ? 'active' : ''}`}
                  onClick={() => setActiveTab('call')}
                >
                  <PhoneCall size={18} />
                  <span>Call Owner (Masked)</span>
                </button>
              </div>
            )}

            {/* TAB 1: Send SMS Alert Flow */}
            {activeTab === 'message' && (
              <div className={tagData.call_only ? 'simple-contact-card simple-sms-card' : 'bystander-action-card glass-card'}>
                {tagData.call_only && tagData.call_forwarding_enabled !== false && (
                  <div className="simple-sms-topbar">
                    <button
                      type="button"
                      className="simple-sms-back"
                      onClick={() => {
                        setAlertError('');
                        setActiveTab('call');
                      }}
                    >
                      <ArrowLeft size={15} />
                      <span>Back to Call</span>
                    </button>
                    <div className="simple-brand-logo">
                      <img src="/carfrndlogo.png" alt="CarFrnd Logo" className="simple-brand-logo-img" style={{ height: 24 }} />
                      <span className="simple-brand-tm" aria-hidden="true">TM</span>
                    </div>
                  </div>
                )}

                {tagData.towing_alerts_enabled === false ? (
                  <div style={{ textAlign: 'center', padding: '18px 10px' }}>
                    <AlertCircle size={28} color="#94A3B8" style={{ marginBottom: 8 }} />
                    <h4 style={{ margin: '0 0 6px', fontSize: '1.02rem', color: '#0F172A' }}>SMS Alerts Disabled by Owner</h4>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B', lineHeight: 1.5 }}>
                      The vehicle owner has turned off emergency parking &amp; towing alerts for this CarFrnd Tag.
                    </p>
                  </div>
                ) : !alertSubmitted ? (
                  <form onSubmit={handleSendAlert} noValidate>
                    <div className="section-title-wrap" style={tagData.call_only ? { textAlign: 'center' } : undefined}>
                      <h4>Send Instant SMS Alert</h4>
                      <p>Select a reason below to notify the vehicle owner via CarFrnd SMS.</p>
                    </div>

                    {alertError && (
                      <div className="alert-error-banner" style={{ marginBottom: '14px' }}>
                        <AlertCircle size={16} />
                        <span>{alertError}</span>
                      </div>
                    )}

                    {/* Dynamic Reasons Grid (synced from Dashboard Settings) */}
                    {loadingReasons ? (
                      <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748B', fontSize: '0.88rem' }}>
                        <RefreshCw size={20} className="spin-slow" color="#FF2B85" style={{ marginBottom: 6 }} />
                        <div>Loading alert reasons...</div>
                      </div>
                    ) : (
                      <div className="reasons-grid">
                        {(dynamicReasons || []).map((reason) => {
                          const IconComponent = ICON_MAP[reason.icon] || AlertTriangle;
                          const isSelected = selectedReason?.code === reason.code;
                          return (
                            <div
                              key={reason.code || reason.id}
                              className={`reason-chip-card ${isSelected ? 'selected' : ''}`}
                              onClick={() => {
                                setSelectedReason(reason);
                                if (alertError) setAlertError('');
                              }}
                            >
                              <div className="reason-icon-wrap">
                                <IconComponent size={19} color={isSelected ? '#FF2B85' : '#475569'} />
                              </div>
                              <div className="reason-content">
                                <span className="reason-title">{reason.title}</span>
                                {reason.description && (
                                  <span className="reason-desc">{reason.description}</span>
                                )}
                              </div>
                              {isSelected && (
                                <div className="selected-check-indicator">
                                  <CheckCircle2 size={16} color="#FF2B85" />
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {dynamicReasons.length === 0 && (
                          <div style={{ fontSize: '0.84rem', color: '#64748B', textAlign: 'center', padding: '12px', background: '#F8FAFC', borderRadius: 12 }}>
                            Type a custom alert note below to notify the owner.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Optional Custom Note */}
                    <div className="form-group-field" style={{ marginTop: '16px' }}>
                      <label className="field-label">Additional Note / Location (Optional)</label>
                      <textarea
                        className="field-textarea"
                        placeholder="e.g. Parked in slot #14, gate #2, lights left ON"
                        rows={2}
                        maxLength={140}
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                      />
                    </div>

                    {/* Optional Sender Mobile */}
                    <div className="form-group-field">
                      <label className="field-label">Your Mobile Number (Optional)</label>
                      <div className="simple-phone-input-wrap">
                        <div className="simple-country-pill" style={{ padding: '10px 12px', fontSize: '0.9rem' }}>
                          <IndiaFlagIcon />
                          <span className="code-text">+91</span>
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          className="text-input simple-phone-field"
                          style={{ padding: '10px 12px', fontSize: '0.95rem' }}
                          placeholder="Optional 10-digit mobile"
                          maxLength={14}
                          value={senderPhone}
                          onChange={(e) => setSenderPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                        />
                      </div>
                      <span className="field-hint">Your phone number is never exposed to the vehicle owner.</span>
                    </div>

                    {/* Submit CTA */}
                    <button
                      type="submit"
                      className="btn-primary full-w simple-connect-btn"
                      style={{ marginTop: '18px' }}
                      disabled={submittingAlert}
                    >
                      {submittingAlert ? (
                        <>
                          <RefreshCw size={18} className="spin-slow" />
                          <span>Sending SMS Alert...</span>
                        </>
                      ) : (
                        <>
                          <Send size={18} />
                          <span>Send SMS Alert to Owner</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  /* Success Confirmation Screen */
                  <div className="alert-success-view text-center">
                    <div className="success-icon-badge">
                      <CheckCircle2 size={44} color="#10B981" />
                    </div>
                    <h3>SMS Alert Sent!</h3>
                    <p className="success-sub">
                      An instant CarFrnd alert notification has been sent via SMS to the registered vehicle owner
                      {(verifiedVehicle?.maskedReg || verifiedVehicle?.regNumber)
                        ? <> for <strong>{verifiedVehicle?.maskedReg || verifiedVehicle?.regNumber}</strong></>
                        : null}
                      .
                    </p>

                    <div className="dispatched-summary-card">
                      <div className="summary-row">
                        <span className="s-label">Selected Reason:</span>
                        <span className="s-val">{selectedReason?.title || 'Parking Assistance'}</span>
                      </div>
                      {customNote && (
                        <div className="summary-row">
                          <span className="s-label">Note:</span>
                          <span className="s-val">"{customNote}"</span>
                        </div>
                      )}
                      <div className="summary-row">
                        <span className="s-label">Status:</span>
                        <span className="s-val text-green">● Sent to Registered Vehicle Owner</span>
                      </div>
                    </div>

                    <p className="thank-you-note">
                      Thank you for helping keep parking smooth and courteous!
                    </p>

                    <div className="alert-success-actions">
                      <button type="button" className="btn-secondary" style={{ flex: 1, padding: '11px 14px', fontSize: '0.88rem' }} onClick={handleResetAlert}>
                        Send Another SMS
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ flex: 1, padding: '11px 14px', fontSize: '0.88rem' }}
                        onClick={() => (tagData.call_only ? setActiveTab('call') : onNavigate('home'))}
                      >
                        {tagData.call_only ? 'Call Owner' : 'Back to Home'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Masked Phone Call Flow */}
            {activeTab === 'call' && (
              <div className="simple-contact-card">
                {/* 1. IDLE / FORM STATE */}
                {(callState === 'idle' || callState === 'initiating') && (
                  <div className="simple-contact-inner">
                    {/* Brand Line Header */}
                    <div className="simple-brand-row">
                      <span className="simple-brand-line" />
                      <div className="simple-brand-logo">
                        <img src="/carfrndlogo.png" alt="CarFrnd Logo" className="simple-brand-logo-img" />
                        <span className="simple-brand-tm" aria-hidden="true">TM</span>
                      </div>
                      <span className="simple-brand-line" />
                    </div>

                    <h2 className="simple-contact-title">Contact the Vehicle Owner</h2>
                    {tagData.call_forwarding_enabled === false ? (
                      <div style={{ textAlign: 'center', padding: '14px 8px' }}>
                        <div className="alert-error-banner" style={{ justifyContent: 'center', marginBottom: 14 }}>
                          <AlertCircle size={16} />
                          <span>Anonymous call forwarding is turned off for this tag by the vehicle owner.</span>
                        </div>
                        {tagData.towing_alerts_enabled !== false && (
                          <button
                            type="button"
                            className="btn-primary full-w"
                            onClick={openSmsAlertView}
                          >
                            <MessageSquare size={17} /> Send SMS Alert Instead
                          </button>
                        )}
                      </div>
                    ) : (
                    <>
                    <p className="simple-contact-sub">
                      Connect privately in a few simple steps.
                    </p>

                    {/* Caller Phone Input Form */}
                    <form onSubmit={handleInitiateCall} className="simple-call-form" noValidate>
                      <div className="simple-phone-input-wrap">
                        <div className="simple-country-pill">
                          <IndiaFlagIcon />
                          <span className="code-text">+91</span>
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          className="text-input simple-phone-field"
                          placeholder="Enter your mobile number"
                          maxLength={14}
                          value={
                            callerPhone.length > 5
                              ? `${callerPhone.slice(0, 5)} ${callerPhone.slice(5)}`
                              : callerPhone
                          }
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            const normalized = digits.length > 10 ? digits.slice(-10) : digits;
                            setCallerPhone(normalized);
                            if (callError) setCallError('');
                          }}
                          disabled={callState === 'initiating'}
                          autoComplete="tel"
                        />
                      </div>

                      {callError && (
                        <div className="alert-error-banner" style={{ marginTop: '12px', textAlign: 'left' }}>
                          <AlertCircle size={16} />
                          <span>{callError}</span>
                        </div>
                      )}

                      <div className="simple-call-btn-wrap">
                        <div className="simple-call-rays" aria-hidden="true">
                          <span className="ray r1" />
                          <span className="ray r2" />
                          <span className="ray r3" />
                        </div>
                        <button
                          type="submit"
                          className="btn-primary full-w simple-connect-btn simple-call-main-btn"
                          disabled={callState === 'initiating'}
                        >
                          {callState === 'initiating' ? (
                            <>
                              <RefreshCw size={20} className="spin-slow" />
                              <span>Connecting...</span>
                            </>
                          ) : (
                            <>
                              <PhoneCall size={21} />
                              <span>Call</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Compact Secondary SMS Alert Trigger */}
                      {tagData.towing_alerts_enabled !== false && (
                        <div className="simple-sms-pill-row">
                          <button
                            type="button"
                            className="simple-sms-trigger-btn"
                            onClick={openSmsAlertView}
                          >
                            <MessageSquare size={16} color="#0F172A" />
                            <span>Send SMS Alert</span>
                            <ChevronRight size={15} color="#475569" />
                          </button>
                        </div>
                      )}

                      {/* 4-Step Visual Connection Row */}
                      <div className="simple-steps-4-row">
                        <div className="simple-step4-item">
                          <div className="simple-step4-circle">
                            <span className="simple-step4-num">1</span>
                            <Smartphone size={18} color="#FF2B85" strokeWidth={2.1} />
                          </div>
                          <span className="simple-step4-label">Enter<br />Number</span>
                        </div>

                        <ChevronRight size={14} className="simple-step4-arrow" />

                        <div className="simple-step4-item">
                          <div className="simple-step4-circle">
                            <span className="simple-step4-num">2</span>
                            <Hand size={18} color="#FF2B85" strokeWidth={2.1} />
                          </div>
                          <span className="simple-step4-label">Tap<br />Call</span>
                        </div>

                        <ChevronRight size={14} className="simple-step4-arrow" />

                        <div className="simple-step4-item">
                          <div className="simple-step4-circle">
                            <span className="simple-step4-num">3</span>
                            <PhoneCall size={18} color="#FF2B85" strokeWidth={2.1} />
                          </div>
                          <span className="simple-step4-label">Answer the<br /><strong>CarFrnd</strong> Call</span>
                        </div>

                        <ChevronRight size={14} className="simple-step4-arrow" />

                        <div className="simple-step4-item">
                          <div className="simple-step4-circle">
                            <span className="simple-step4-num">4</span>
                            <Users size={18} color="#FF2B85" strokeWidth={2.1} />
                          </div>
                          <span className="simple-step4-label">Get Connected<br />to the Owner</span>
                        </div>
                      </div>

                      {/* Green Call Duration Limit Banner */}
                      <div className="simple-limit-box simple-limit-box-compact">
                        <div className="simple-limit-clock">
                          <Clock size={22} color="#16A34A" strokeWidth={2.2} />
                        </div>
                        <span className="simple-limit-sep" />
                        <div className="simple-limit-copy">
                          <strong>Call duration limited to 90 seconds</strong>
                          <span>The call will automatically disconnect after 90 seconds.</span>
                        </div>
                      </div>
                    </form>
                    </>
                    )}
                  </div>
                )}

                {/* 2. ANSWER INCOMING CALL STATE (clean single card matching Image 1; no technical Voice Bridge view) */}
                {(callState === 'ringing' || callState === 'connected') && (
                  <div className="simple-answer-view">
                    <div className="simple-brand-row">
                      <span className="simple-brand-line" />
                      <div className="simple-brand-logo">
                        <img src="/carfrndlogo.png" alt="CarFrnd Logo" className="simple-brand-logo-img" />
                        <span className="simple-brand-tm" aria-hidden="true">TM</span>
                      </div>
                      <span className="simple-brand-line" />
                    </div>

                    <div className="simple-ring-hero">
                      <div className="simple-ring-rays" aria-hidden="true">
                        <span className="ray ray-1" />
                        <span className="ray ray-2" />
                        <span className="ray ray-3" />
                      </div>
                      <div className="simple-ring-outer">
                        <div className="simple-ring-mid">
                          <div className="simple-ring-core">
                            <PhoneCall size={36} color="#FFFFFF" className="shake-anim" />
                          </div>
                        </div>
                      </div>
                    </div>

                    <h2 className="simple-answer-title">Answer Your Incoming Call</h2>
                    <p className="simple-answer-sub">
                      Answer the call from <strong>CarFrnd</strong> to connect with the vehicle owner.
                    </p>

                    <div className="simple-limit-box">
                      <div className="simple-limit-clock">
                        <Clock size={24} color="#16A34A" strokeWidth={2.2} />
                      </div>
                      <span className="simple-limit-sep" />
                      <div className="simple-limit-copy">
                        <strong>Call duration limited to {callData?.timeLimitSeconds || 90} seconds</strong>
                        <span>The call will automatically disconnect after {callData?.timeLimitSeconds || 90} seconds.</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="simple-answer-back-link"
                      onClick={handleResetCall}
                    >
                      Done / Try another number
                    </button>
                  </div>
                )}

                {/* 3. ENDED STATE */}
                {callState === 'ended' && (
                  <div className="text-center call-ended-view">
                    <div className="ended-icon-circle">
                      <CheckCircle2 size={46} color="#10B981" />
                    </div>
                    <h3>Call Completed</h3>
                    <p className="call-explain-text">
                      Thank you for using CarFrnd privacy calling to communicate with the vehicle owner!
                    </p>
                    <div className="btn-group-dual" style={{ marginTop: '20px' }}>
                      <button className="btn-secondary" onClick={handleResetCall}>
                        Call Again
                      </button>
                      <button className="btn-primary flex-1" onClick={() => onNavigate('home')}>
                        Back to Home
                      </button>
                    </div>
                  </div>
                )}

                {/* 4. FAILED / UNANSWERED STATE */}
                {callState === 'failed' && (
                  <div className="text-center call-failed-view">
                    <div className="failed-icon-circle">
                      <AlertTriangle size={44} color="#F59E0B" />
                    </div>
                    <h3>Call Unanswered or Busy</h3>
                    <p className="call-explain-text">
                      {tagData?.call_only
                        ? 'The incoming call was not answered or could not be connected. Please tap Retry Call and answer the CarFrnd call first.'
                        : 'The phone call could not be completed. You can send an instant high-priority SMS alert so the driver gets notified immediately!'}
                    </p>

                    <div className="btn-group-dual" style={{ marginTop: '20px' }}>
                      {!tagData?.call_only ? (
                        <button
                          className="btn-primary flex-1"
                          onClick={() => {
                            handleResetCall();
                            setActiveTab('message');
                          }}
                        >
                          <Send size={16} /> Send SMS Alert Now
                        </button>
                      ) : (
                        <button className="btn-primary flex-1" onClick={handleResetCall}>
                          Retry Call
                        </button>
                      )}
                      <button
                        className="btn-secondary"
                        onClick={tagData?.call_only ? () => onNavigate('home') : handleResetCall}
                      >
                        {tagData?.call_only ? 'Back to Home' : 'Retry Call'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>


      {/* Styles */}
      <style>{`
        .public-scan-container {
          min-height: auto;
          background: #FFFFFF;
          padding-top: 72px;
          padding-bottom: 24px;
        }

        .scan-navbar {
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid #E2E8F0;
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          z-index: 100;
          padding: 12px 0;
        }

        .scan-nav-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .scan-back-btn {
          background: none;
          border: 1px solid #CBD5E1;
          padding: 7px 14px;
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

        .scan-back-btn:hover {
          background: #F1F5F9;
          color: #0F172A;
        }

        .scan-brand-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.86rem;
          font-weight: 800;
          color: #FF2B85;
          background: #FFF0F6;
          border: 1px solid rgba(255, 43, 133, 0.2);
          padding: 6px 14px;
          border-radius: 20px;
        }

        .scan-main-content {
          max-width: 580px;
          margin: 0 auto;
          padding: 16px;
        }

        .scan-status-card {
          padding: 40px 24px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 20px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);
        }

        .scan-badge-warn {
          display: flex;
          justify-content: center;
          margin-bottom: 16px;
        }

        .scan-badge-err {
          display: flex;
          justify-content: center;
          margin-bottom: 16px;
        }

        .scan-tag-code-text {
          font-size: 1.1rem;
          color: #1E293B;
          margin: 8px 0;
        }

        .scan-sub-explain {
          color: #64748B;
          font-size: 0.92rem;
          line-height: 1.5;
        }

        /* Verification Gate Card */
        .verification-gate-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 22px;
          padding: 30px 24px;
          box-shadow: 0 12px 36px -8px rgba(15, 23, 42, 0.1);
        }

        .gate-icon-badge {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          background: #FFF0F6;
          border: 2px solid rgba(255, 43, 133, 0.2);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px auto;
        }

        .gate-header h3 {
          font-size: 1.35rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 8px;
        }

        .gate-subtext {
          font-size: 0.92rem;
          color: #64748B;
          line-height: 1.5;
          margin-bottom: 24px;
        }

        /* Teaser Plate */
        .teaser-plate-wrap {
          background: #F8FAFC;
          border: 1.5px dashed #CBD5E1;
          border-radius: 16px;
          padding: 16px;
          text-align: center;
          margin-bottom: 24px;
        }

        .teaser-plate {
          display: inline-flex;
          align-items: center;
          background: #FFFFFF;
          border: 3px solid #334155;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 4px 12px rgba(0,0,0,0.06);
        }

        .teaser-ind {
          background: #0284C7;
          color: #FFFFFF;
          font-size: 0.72rem;
          font-weight: 900;
          padding: 8px 8px;
        }

        .teaser-chars {
          font-family: 'Courier New', monospace;
          font-size: 1.45rem;
          font-weight: 900;
          letter-spacing: 0.1em;
          color: #0F172A;
          padding: 8px 16px;
        }

        .teaser-unknown {
          color: #FF2B85;
        }

        .teaser-meta {
          font-size: 0.88rem;
          font-weight: 700;
          color: #475569;
          margin-top: 8px;
        }

        /* Verify Form */
        .verify-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .verify-label {
          display: block;
          font-size: 0.88rem;
          font-weight: 700;
          color: #1E293B;
          margin-bottom: 8px;
        }

        .verify-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }

        .input-key-icon {
          position: absolute;
          left: 16px;
          color: #94A3B8;
        }

        .verify-input {
          width: 100%;
          padding: 14px 16px 14px 48px;
          font-family: 'Courier New', monospace;
          font-size: 1.6rem;
          font-weight: 900;
          letter-spacing: 0.35em;
          color: #0F172A;
          border: 2px solid #CBD5E1;
          border-radius: 14px;
          outline: none;
          transition: all 0.2s;
          background: #F8FAFC;
        }

        .verify-input:focus {
          border-color: #FF2B85;
          background: #FFFFFF;
          box-shadow: 0 0 0 4px rgba(255, 43, 133, 0.12);
        }

        .input-hint-small {
          display: block;
          font-size: 0.78rem;
          color: #94A3B8;
          margin-top: 6px;
        }

        .verify-error-box {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #FEF2F2;
          border: 1px solid #FECACA;
          color: #DC2626;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 0.86rem;
          font-weight: 600;
          animation: shake 0.35s ease-in-out;
        }

        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-6px); }
          75% { transform: translateX(6px); }
        }

        .verify-submit-btn {
          padding: 15px;
          font-size: 1.05rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }

        .no-signin-reassurance {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 0.8rem;
          color: #64748B;
        }

        /* Active Layout */
        .scan-active-layout {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        /* Vehicle License Plate Card */
        .vehicle-plate-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 20px;
          padding: 24px;
          box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.08);
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }

        .plate-top-row {
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
        }

        .secure-badge {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: 700;
          color: #065F46;
          background: #ECFDF5;
          padding: 4px 10px;
          border-radius: 12px;
        }

        .live-pulse-badge {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: 700;
          color: #0F172A;
        }

        .green-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10B981;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
        }

        /* High-Contrast Indian License Plate */
        .license-plate-display {
          display: inline-flex;
          align-items: center;
          background: #FFFFFF;
          border: 3.5px solid #1E293B;
          border-radius: 10px;
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
          overflow: hidden;
          margin: 6px 0 16px 0;
        }

        .plate-ind-strip {
          background: #0284C7;
          color: #FFFFFF;
          padding: 10px 10px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          border-right: 2px solid #1E293B;
        }

        .ind-text {
          font-size: 0.74rem;
          font-weight: 900;
          letter-spacing: 0.05em;
        }

        .ind-chakra-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #FFFFFF;
          margin-top: 3px;
        }

        .plate-number-box {
          font-family: 'Courier New', monospace;
          font-size: 1.65rem;
          font-weight: 900;
          letter-spacing: 0.12em;
          color: #0F172A;
          padding: 8px 20px;
        }

        .vehicle-meta-info {
          font-size: 1.05rem;
          font-weight: 700;
          color: #334155;
          margin-bottom: 16px;
        }

        .veh-color {
          color: #64748B;
          font-weight: 500;
        }

        .privacy-reassurance-banner {
          background: #F0FDF4;
          border: 1px solid #BBF7D0;
          border-radius: 12px;
          padding: 10px 14px;
          font-size: 0.84rem;
          color: #166534;
          display: flex;
          align-items: flex-start;
          gap: 10px;
          text-align: left;
          width: 100%;
        }

        /* Mode Switcher */
        .action-mode-switcher {
          display: flex;
          background: #E2E8F0;
          padding: 4px;
          border-radius: 14px;
          gap: 4px;
        }

        .mode-btn {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 16px;
          border: none;
          background: none;
          border-radius: 11px;
          font-size: 0.92rem;
          font-weight: 700;
          color: #64748B;
          cursor: pointer;
          transition: all 0.2s;
        }

        .mode-btn.active {
          background: #FFFFFF;
          color: #0F172A;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.06);
        }

        /* Action Card */
        .bystander-action-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 20px;
          padding: 24px;
          box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.08);
        }

        .section-title-wrap h4 {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 4px;
        }

        .section-title-wrap p {
          font-size: 0.88rem;
          color: #64748B;
          margin-bottom: 18px;
        }

        /* Dynamic Reasons Grid */
        .reasons-grid {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .reason-chip-card {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 14px 16px;
          background: #F8FAFC;
          border: 1.5px solid #E2E8F0;
          border-radius: 14px;
          cursor: pointer;
          transition: all 0.15s ease-in-out;
          position: relative;
        }

        .reason-chip-card:hover {
          background: #F1F5F9;
          border-color: #CBD5E1;
        }

        .reason-chip-card.selected {
          background: #FFF0F6;
          border-color: #FF2B85;
          box-shadow: 0 4px 14px rgba(255, 43, 133, 0.12);
        }

        .reason-icon-wrap {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .reason-content {
          flex: 1;
          display: flex;
          flex-direction: column;
        }

        .reason-title {
          font-weight: 800;
          font-size: 0.94rem;
          color: #0F172A;
        }

        .reason-desc {
          font-size: 0.8rem;
          color: #64748B;
          margin-top: 2px;
          line-height: 1.3;
        }

        .selected-check-indicator {
          margin-left: 8px;
        }

        .form-group-field {
          margin-top: 14px;
        }

        .field-label {
          display: block;
          font-size: 0.84rem;
          font-weight: 700;
          color: #334155;
          margin-bottom: 6px;
        }

        .field-textarea {
          width: 100%;
          padding: 10px 14px;
          border: 1.5px solid #CBD5E1;
          border-radius: 12px;
          font-family: inherit;
          font-size: 0.9rem;
          outline: none;
          transition: border-color 0.2s;
        }

        .field-textarea:focus {
          border-color: #FF2B85;
        }

        .field-input {
          width: 100%;
          padding: 10px 14px;
          border: 1.5px solid #CBD5E1;
          border-radius: 12px;
          font-size: 0.9rem;
          outline: none;
          transition: border-color 0.2s;
        }

        .field-input:focus {
          border-color: #FF2B85;
        }

        .field-hint {
          display: block;
          font-size: 0.78rem;
          color: #94A3B8;
          margin-top: 4px;
        }

        .submit-alert-btn {
          margin-top: 20px;
          padding: 14px;
          font-size: 1rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }

        /* Success View */
        .alert-success-view {
          padding: 4px 2px 0;
        }

        .success-icon-badge {
          display: flex;
          justify-content: center;
          margin-bottom: 10px;
        }

        .alert-success-view h3 {
          font-size: 1.3rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 6px;
        }

        .success-sub {
          font-size: 0.88rem;
          color: #475569;
          margin-bottom: 14px;
          line-height: 1.4;
        }

        .dispatched-summary-card {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 14px;
          padding: 12px 14px;
          text-align: left;
          margin-bottom: 12px;
        }

        .summary-row {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          padding: 5px 0;
          font-size: 0.85rem;
          border-bottom: 1px dashed #E2E8F0;
        }

        .summary-row:last-child {
          border-bottom: none;
        }

        .s-label {
          color: #64748B;
          font-weight: 600;
          flex-shrink: 0;
        }

        .s-val {
          color: #0F172A;
          font-weight: 700;
          text-align: right;
        }

        .text-green {
          color: #10B981 !important;
        }

        .thank-you-note {
          font-size: 0.82rem;
          font-weight: 600;
          color: #64748B;
          margin-bottom: 14px;
        }

        .alert-success-actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          align-items: center;
          gap: 10px;
          width: 100%;
          margin: 0;
        }

        .alert-success-actions .btn-secondary,
        .alert-success-actions .btn-primary {
          width: 100%;
          white-space: nowrap;
          justify-content: center;
          padding: 11px 10px;
          font-size: 0.86rem;
        }

        /* Call Tab Styles */
        .call-hero-icon {
          display: flex;
          justify-content: center;
          margin: 10px 0 16px 0;
        }

        .call-icon-halo {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          background: rgba(255, 43, 133, 0.1);
          border: 1px solid rgba(255, 43, 133, 0.25);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .call-explain-text {
          font-size: 0.94rem;
          color: #64748B;
          max-width: 420px;
          margin: 0 auto 20px auto;
          line-height: 1.5;
        }

        .call-steps-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
          margin-bottom: 24px;
        }

        .c-step {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          padding: 12px 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          font-size: 0.78rem;
          font-weight: 700;
          color: #334155;
          text-align: center;
        }

        .c-num {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: #FF2B85;
          color: #FFFFFF;
          font-size: 0.75rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .masked-call-form {
          text-align: left;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 16px;
          padding: 20px;
        }

        .phone-input-wrap {
          display: flex;
          align-items: center;
          border: 1.5px solid #CBD5E1;
          border-radius: 12px;
          overflow: hidden;
          background: #FFFFFF;
          transition: border-color 0.2s;
        }

        .phone-input-wrap:focus-within {
          border-color: #FF2B85;
          box-shadow: 0 0 0 3px rgba(255, 43, 133, 0.12);
        }

        .country-code-pill {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 12px 14px;
          background: #F1F5F9;
          border-right: 1px solid #CBD5E1;
          font-size: 0.95rem;
          font-weight: 700;
          color: #334155;
          user-select: none;
        }

        .phone-field {
          flex: 1;
          border: none;
          padding: 12px 14px;
          font-size: 1.05rem;
          font-weight: 700;
          color: #0F172A;
          letter-spacing: 0.5px;
          outline: none;
        }

        .input-hint-small {
          font-size: 0.8rem;
          color: #64748B;
          margin-top: 6px;
          line-height: 1.4;
        }

        .call-privacy-shield-box {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-top: 18px;
          padding: 12px 14px;
          background: #ECFDF5;
          border: 1px solid #A7F3D0;
          border-radius: 12px;
          font-size: 0.82rem;
          color: #065F46;
          line-height: 1.45;
        }

        .call-cta-btn {
          padding: 15px;
          font-size: 1.02rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }

        /* Clean Seamless Full-Canvas Contact View (no outer card clutter) */
        .scan-simple-mode {
          max-width: 440px;
          margin: 2px auto 0;
        }

        .simple-contact-card {
          background: transparent;
          border: none;
          border-radius: 0;
          padding: 4px 2px 12px;
          box-shadow: none;
        }

        .simple-contact-inner {
          text-align: center;
        }

        .simple-brand-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 14px;
          margin-bottom: 12px;
        }

        .simple-brand-line {
          flex: 1;
          max-width: 58px;
          height: 1.5px;
          background: linear-gradient(90deg, transparent, #F472B6);
        }

        .simple-brand-line:last-child {
          background: linear-gradient(90deg, #F472B6, transparent);
        }

        .simple-brand-logo {
          display: inline-flex;
          align-items: center;
          position: relative;
        }

        .simple-brand-logo-img {
          height: 30px;
          width: auto;
          max-width: 170px;
          object-fit: contain;
          display: block;
        }

        .simple-brand-tm {
          font-size: 0.52rem;
          font-weight: 800;
          color: #FF2B85;
          letter-spacing: 0.02em;
          align-self: flex-start;
          margin-top: 4px;
          margin-left: 2px;
          line-height: 1;
          user-select: none;
        }

        .simple-contact-title {
          font-size: 1.55rem;
          font-weight: 900;
          color: #0F172A;
          margin: 0 0 8px 0;
          letter-spacing: -0.02em;
          line-height: 1.2;
        }

        .simple-contact-sub {
          font-size: 0.94rem;
          color: #475569;
          margin: 0 0 16px 0;
          line-height: 1.4;
        }

        .simple-call-form {
          display: flex;
          flex-direction: column;
        }

        .simple-phone-input-wrap {
          display: flex;
          align-items: center;
          background: #FFFFFF;
          border: 1.5px solid #CBD5E1;
          border-radius: 14px;
          overflow: hidden;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .simple-phone-input-wrap:focus-within {
          border-color: #FF2B85;
          box-shadow: 0 0 0 3px rgba(255, 43, 133, 0.14);
        }

        .simple-country-pill {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 13px 14px 13px 16px;
          border-right: 1px solid #E2E8F0;
          font-size: 1rem;
          font-weight: 800;
          color: #0F172A;
          background: #FFFFFF;
          user-select: none;
          flex-shrink: 0;
        }

        .simple-phone-field {
          flex: 1;
          min-width: 0;
          border: none;
          background: #FFFFFF;
          padding: 13px 16px;
          font-size: 1.12rem;
          font-weight: 700;
          color: #0F172A;
          letter-spacing: 0.04em;
          outline: none;
        }

        .simple-phone-field::placeholder {
          color: #94A3B8;
          font-weight: 600;
        }

        .simple-privacy-box {
          margin-top: 16px;
          background: #E8F8EE;
          border: 1px solid #C6EDD5;
          border-radius: 14px;
          padding: 14px 16px;
          display: flex;
          align-items: center;
          gap: 12px;
          text-align: left;
        }

        .simple-privacy-icon {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          background: #D1FAE5;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .simple-privacy-copy {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .simple-privacy-copy strong {
          font-size: 0.94rem;
          font-weight: 800;
          color: #14532D;
        }

        .simple-privacy-copy span {
          font-size: 0.82rem;
          color: #1E293B;
          line-height: 1.38;
        }

        .simple-connect-btn {
          margin-top: 14px;
          padding: 15px 20px;
          border-radius: 999px;
          font-size: 1.08rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          box-shadow: 0 10px 24px rgba(255, 43, 133, 0.28);
        }

        .simple-call-btn-wrap {
          position: relative;
        }

        .simple-call-main-btn {
          font-size: 1.25rem;
          padding: 14px 20px;
        }

        .simple-call-rays {
          position: absolute;
          top: -2px;
          right: -4px;
          width: 24px;
          height: 24px;
          pointer-events: none;
        }

        .simple-call-rays .ray {
          position: absolute;
          background: #FF2B85;
          border-radius: 99px;
        }

        .simple-call-rays .ray.r1 {
          width: 3px;
          height: 10px;
          left: 2px;
          top: 0;
          transform: rotate(20deg);
        }

        .simple-call-rays .ray.r2 {
          width: 3px;
          height: 11px;
          left: 10px;
          top: 4px;
          transform: rotate(48deg);
        }

        .simple-call-rays .ray.r3 {
          width: 3px;
          height: 10px;
          left: 14px;
          top: 13px;
          transform: rotate(74deg);
        }

        .simple-sms-pill-row {
          display: flex;
          justify-content: center;
          margin-top: 12px;
        }

        .simple-sms-trigger-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          background: #FFFFFF;
          border: 1.5px solid #E2E8F0;
          border-radius: 14px;
          padding: 9px 18px;
          font-size: 0.9rem;
          font-weight: 800;
          color: #0F172A;
          cursor: pointer;
          box-shadow: 0 3px 10px rgba(15, 23, 42, 0.06);
          transition: all 0.18s ease;
        }

        .simple-sms-trigger-btn:hover {
          border-color: #FF2B85;
          background: #FFF7FB;
          transform: translateY(-1px);
        }

        .simple-steps-4-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 4px;
          margin-top: 18px;
          padding: 4px 0 2px;
        }

        .simple-step4-item {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 7px;
        }

        .simple-step4-circle {
          position: relative;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #FFF1F7;
          border: 1.5px solid #FBCFE8;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .simple-step4-num {
          position: absolute;
          top: -6px;
          left: 50%;
          transform: translateX(-50%);
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #FF2B85;
          color: #FFFFFF;
          font-size: 0.68rem;
          font-weight: 900;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 1.5px solid #FFFFFF;
          box-shadow: 0 2px 6px rgba(255, 43, 133, 0.25);
        }

        .simple-step4-label {
          font-size: 0.72rem;
          font-weight: 700;
          color: #1E293B;
          line-height: 1.25;
        }

        .simple-step4-label strong {
          color: #E11D74;
          font-weight: 800;
        }

        .simple-step4-arrow {
          color: #94A3B8;
          flex-shrink: 0;
          margin-top: 14px;
        }

        .simple-limit-box-compact {
          margin-top: 16px;
        }

        .simple-sms-card {
          text-align: left;
        }

        .simple-sms-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: 14px;
          margin-bottom: 14px;
          border-bottom: 1px solid #F1F5F9;
        }

        .simple-sms-back {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          padding: 6px 12px;
          font-size: 0.82rem;
          font-weight: 700;
          color: #0F172A;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .simple-sms-back:hover {
          background: #FFF1F7;
          border-color: #FBCFE8;
          color: #BE185D;
        }

        .simple-duration-footer {
          margin-top: 18px;
          padding-top: 4px;
          text-align: center;
        }

        .simple-duration-head {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-size: 0.92rem;
          color: #0F172A;
        }

        .simple-duration-sep {
          color: #CBD5E1;
          font-weight: 400;
        }

        .simple-duration-note {
          margin: 6px 0 0 0;
          font-size: 0.84rem;
          color: #475569;
        }

        .simple-how-box {
          margin-top: 16px;
          background: #F4F5FA;
          border: 1px solid #E5E7F3;
          border-radius: 16px;
          padding: 16px 14px 14px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          text-align: left;
        }

        .simple-how-left {
          flex: 1;
          min-width: 0;
        }

        .simple-how-heading {
          margin: 0 0 11px 0;
          font-size: 1rem;
          font-weight: 900;
          color: #0F172A;
          letter-spacing: -0.01em;
        }

        .simple-how-steps {
          display: flex;
          flex-direction: column;
        }

        .simple-how-step {
          display: flex;
          align-items: stretch;
          gap: 10px;
        }

        .simple-how-marker {
          display: flex;
          flex-direction: column;
          align-items: center;
          flex-shrink: 0;
        }

        .simple-how-num {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: #FF2B85;
          color: #FFFFFF;
          font-size: 0.74rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .simple-how-dash {
          width: 0;
          flex: 1;
          min-height: 12px;
          border-left: 2px dashed #F472B6;
          margin: 3px 0;
        }

        .simple-how-text {
          font-size: 0.82rem;
          color: #1E293B;
          line-height: 1.38;
          padding-top: 2px;
          padding-bottom: 10px;
        }

        .simple-how-step:last-child .simple-how-text {
          padding-bottom: 0;
        }

        .simple-how-text strong {
          color: #E11D74;
          font-weight: 800;
        }

        .simple-how-phone-wrap {
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        /* Clean Answer Your Incoming Call View (Image 1 layout) */
        .simple-answer-view {
          text-align: center;
          padding: 4px 0 2px;
        }

        .simple-ring-hero {
          position: relative;
          width: 132px;
          height: 132px;
          margin: 10px auto 18px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .simple-ring-rays {
          position: absolute;
          top: 4px;
          right: 2px;
          width: 30px;
          height: 30px;
          pointer-events: none;
        }

        .simple-ring-rays .ray {
          position: absolute;
          background: #FF2B85;
          border-radius: 99px;
        }

        .simple-ring-rays .ray-1 {
          width: 3.5px;
          height: 14px;
          left: 6px;
          top: 0;
          transform: rotate(22deg);
        }

        .simple-ring-rays .ray-2 {
          width: 3.5px;
          height: 15px;
          left: 16px;
          top: 8px;
          transform: rotate(50deg);
        }

        .simple-ring-rays .ray-3 {
          width: 3.5px;
          height: 13px;
          left: 19px;
          top: 20px;
          transform: rotate(78deg);
        }

        .simple-ring-outer {
          width: 120px;
          height: 120px;
          border-radius: 50%;
          background: #FCE7F3;
          display: flex;
          align-items: center;
          justify-content: center;
          animation: simplePulseOuter 2.2s ease-in-out infinite;
        }

        .simple-ring-mid {
          width: 96px;
          height: 96px;
          border-radius: 50%;
          background: #FBCFE8;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .simple-ring-core {
          width: 74px;
          height: 74px;
          border-radius: 50%;
          background: linear-gradient(135deg, #FF2B85 0%, #E11D74 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 10px 26px rgba(255, 43, 133, 0.35);
        }

        @keyframes simplePulseOuter {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.06); }
        }

        .simple-answer-title {
          font-size: 1.48rem;
          font-weight: 900;
          color: #0F172A;
          margin: 0 0 8px 0;
          letter-spacing: -0.02em;
        }

        .simple-answer-sub {
          font-size: 0.96rem;
          color: #334155;
          margin: 0 auto 22px;
          max-width: 310px;
          line-height: 1.42;
        }

        .simple-answer-sub strong {
          color: #E11D74;
          font-weight: 800;
        }

        .simple-limit-box {
          background: #ECFDF5;
          border: 1px solid #C6EDD5;
          border-radius: 14px;
          padding: 14px 16px;
          display: flex;
          align-items: center;
          gap: 12px;
          text-align: left;
        }

        .simple-limit-clock {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: #DCFCE7;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .simple-limit-sep {
          width: 1px;
          height: 36px;
          background: #CBE9D5;
          flex-shrink: 0;
        }

        .simple-limit-copy {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .simple-limit-copy strong {
          font-size: 0.95rem;
          font-weight: 800;
          color: #0F172A;
        }

        .simple-limit-copy span {
          font-size: 0.81rem;
          color: #334155;
          line-height: 1.35;
        }

        .simple-answer-back-link {
          margin-top: 16px;
          background: none;
          border: none;
          font-size: 0.84rem;
          font-weight: 700;
          color: #64748B;
          cursor: pointer;
          text-decoration: underline;
        }

        .simple-answer-back-link:hover {
          color: #0F172A;
        }

        /* Ringing View */
        .call-ringing-view {
          padding: 10px 0;
        }

        .call-pulse-ring-wrap {
          position: relative;
          width: 96px;
          height: 96px;
          margin: 0 auto 20px auto;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .pulse-ring-anim {
          position: absolute;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          background: rgba(255, 43, 133, 0.3);
          animation: pulseRing 2s cubic-bezier(0.215, 0.61, 0.355, 1) infinite;
        }

        .pulse-ring-anim.delay-1 {
          animation-delay: 0.6s;
        }

        @keyframes pulseRing {
          0% {
            transform: scale(0.7);
            opacity: 0.9;
          }
          100% {
            transform: scale(1.6);
            opacity: 0;
          }
        }

        .call-ringing-circle {
          position: relative;
          z-index: 2;
          width: 76px;
          height: 76px;
          border-radius: 50%;
          background: linear-gradient(135deg, #FF2B85 0%, #D81B60 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 10px 25px rgba(255, 43, 133, 0.4);
        }

        .shake-anim {
          animation: phoneShake 1.4s infinite;
        }

        @keyframes phoneShake {
          0%, 100% { transform: rotate(0deg); }
          10%, 30%, 50%, 70% { transform: rotate(-10deg); }
          20%, 40%, 60% { transform: rotate(10deg); }
          80% { transform: rotate(0deg); }
        }

        .ringing-title {
          font-size: 1.4rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 6px;
        }

        .ringing-sub {
          font-size: 0.92rem;
          color: #64748B;
          margin-bottom: 20px;
        }

        .virtual-caller-id-card {
          background: #0F172A;
          color: #FFFFFF;
          border-radius: 16px;
          padding: 20px;
          margin-bottom: 22px;
          box-shadow: 0 10px 25px rgba(15, 23, 42, 0.15);
        }

        .vc-label {
          display: block;
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: #94A3B8;
          font-weight: 700;
          margin-bottom: 6px;
        }

        .vc-number-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          margin-bottom: 8px;
        }

        .vc-badge {
          background: #FF2B85;
          color: #FFFFFF;
          font-size: 0.72rem;
          font-weight: 800;
          padding: 3px 8px;
          border-radius: 6px;
          letter-spacing: 0.3px;
        }

        .vc-number {
          font-size: 1.55rem;
          letter-spacing: 1px;
          color: #FFFFFF;
          font-family: monospace;
        }

        .vc-hint {
          font-size: 0.86rem;
          color: #CBD5E1;
          margin: 0;
          line-height: 1.4;
        }

        .call-timeline-steps {
          display: flex;
          flex-direction: column;
          gap: 10px;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 14px;
          padding: 14px 16px;
          text-align: left;
        }

        .t-step {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.84rem;
          font-weight: 600;
          color: #334155;
        }

        .t-step.active {
          color: #0F172A;
          font-weight: 700;
        }

        .t-step.pulse-step {
          color: #FF2B85;
        }

        .t-step.pending {
          color: #94A3B8;
        }

        .t-dot {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          border: 2px solid #CBD5E1;
          margin-left: 1px;
        }

        .btn-outline-cancel {
          background: #FFFFFF;
          border: 1.5px solid #CBD5E1;
          color: #64748B;
          border-radius: 12px;
          padding: 12px 18px;
          font-weight: 700;
          font-size: 0.9rem;
          cursor: pointer;
          transition: all 0.2s;
        }

        .btn-outline-cancel:hover {
          background: #F1F5F9;
          color: #0F172A;
          border-color: #94A3B8;
        }

        /* Connected View */
        .call-connected-view {
          padding: 16px 0;
        }

        .connected-icon-circle {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background: #ECFDF5;
          border: 2px solid #10B981;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px auto;
        }

        .connected-title {
          font-size: 1.35rem;
          font-weight: 800;
          color: #065F46;
          margin-bottom: 6px;
        }

        .connected-sub {
          font-size: 0.92rem;
          color: #475569;
          margin-bottom: 18px;
        }

        .call-in-progress-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: #ECFDF5;
          color: #047857;
          border: 1px solid #A7F3D0;
          padding: 8px 16px;
          border-radius: 20px;
          font-size: 0.85rem;
          font-weight: 700;
        }

        .live-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10B981;
          animation: livePulse 1.5s infinite;
        }

        @keyframes livePulse {
          0% { transform: scale(0.9); opacity: 0.7; }
          50% { transform: scale(1.3); opacity: 1; }
          100% { transform: scale(0.9); opacity: 0.7; }
        }

        /* Ended View */
        .call-ended-view {
          padding: 16px 0;
        }

        .ended-icon-circle {
          width: 76px;
          height: 76px;
          border-radius: 50%;
          background: #ECFDF5;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px auto;
        }

        /* Failed View */
        .call-failed-view {
          padding: 16px 0;
        }

        .failed-icon-circle {
          width: 76px;
          height: 76px;
          border-radius: 50%;
          background: #FEF3C7;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px auto;
        }

        @media (max-width: 600px) {
          .public-scan-container {
            padding-top: 62px;
            padding-bottom: 18px;
          }
          .scan-main-content {
            padding: 6px 14px 4px;
          }
          .simple-contact-card {
            padding: 0;
          }
          .simple-contact-title {
            font-size: 1.38rem;
          }
          .simple-contact-sub {
            font-size: 0.88rem;
            margin-bottom: 14px;
          }
          .simple-country-pill {
            padding: 12px 11px 12px 13px;
            font-size: 0.94rem;
          }
          .simple-phone-field {
            padding: 12px 12px;
            font-size: 1.02rem;
          }
          .simple-steps-4-row {
            margin-top: 14px;
          }
          .simple-step4-circle {
            width: 38px;
            height: 38px;
          }
          .simple-step4-label {
            font-size: 0.65rem;
          }
          .simple-step4-arrow {
            margin-top: 12px;
          }
          .simple-limit-box {
            padding: 10px 12px;
            gap: 10px;
          }
          .simple-limit-box-compact {
            margin-top: 12px;
          }
          .simple-limit-copy strong {
            font-size: 0.84rem;
          }
          .simple-limit-copy span {
            font-size: 0.74rem;
          }
        }
      `}</style>
    </div>
  );
}
