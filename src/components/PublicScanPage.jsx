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
  Clock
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
              setDynamicReasons(data.reasons);
              setSelectedReason(data.reasons[0]);
            }
          } else if (data.status === 'active' && data.accessible) {
            // Active call-only sticker from carfrndwebsite-dashboard API (zero PII exposed)
            setIsVerified(true);
            setActiveTab('call');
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

  // Handle Alert Dispatch
  const handleSendAlert = async (e) => {
    e.preventDefault();
    if (!selectedReason && !customNote.trim()) {
      alert('Please select a reason or enter a brief note.');
      return;
    }

    setSubmittingAlert(true);
    try {
      const payload = {
        token: effectiveToken,
        secureToken: tagData?.secureToken || effectiveToken,
        serialNumber: tagData?.serialNumber || effectiveToken,
        vehicleNo: verifiedVehicle?.regNumber || tagData?.vehicle?.maskedReg,
        reasonCode: selectedReason?.code || 'CUSTOM_ALERT',
        reasonTitle: selectedReason?.title || 'Bystander Parking Alert',
        customMessage: customNote.trim(),
        senderPhone: senderPhone.trim()
      };

      const res = await fetch(PUBLIC_API.createAlert, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      if (res.ok && result.success) {
        setAlertSubmitted(true);
        setLastDispatchedAlert(result.alert);
        confetti({
          particleCount: 120,
          spread: 80,
          origin: { y: 0.6 }
        });
      } else {
        alert(result.error || 'Failed to dispatch alert. Please try again.');
      }
    } catch (err) {
      console.error('Alert submit error:', err);
      alert('Failed to dispatch alert to vehicle owner. Please try again.');
    } finally {
      setSubmittingAlert(false);
    }
  };

  const handleResetAlert = () => {
    setAlertSubmitted(false);
    setCustomNote('');
    setSenderPhone('');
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
          setCallState(data.call.mode === 'sandbox' ? 'connected' : 'ringing');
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

            {/* TAB 1: Send Alert Message Flow */}
            {activeTab === 'message' && (
              <div className="bystander-action-card glass-card">
                {!alertSubmitted ? (
                  <form onSubmit={handleSendAlert}>
                    <div className="section-title-wrap">
                      <h4>What's the issue with this vehicle?</h4>
                      <p>Select a dynamic parking reason below to notify the owner immediately.</p>
                    </div>

                    {/* Dynamic Reasons Grid */}
                    <div className="reasons-grid">
                      {(dynamicReasons || []).map((reason) => {
                        const IconComponent = ICON_MAP[reason.icon] || AlertTriangle;
                        const isSelected = selectedReason?.code === reason.code;
                        return (
                          <div 
                            key={reason.code} 
                            className={`reason-chip-card ${isSelected ? 'selected' : ''}`}
                            onClick={() => setSelectedReason(reason)}
                          >
                            <div className="reason-icon-wrap">
                              <IconComponent size={20} color={isSelected ? '#FF2B85' : '#475569'} />
                            </div>
                            <div className="reason-content">
                              <span className="reason-title">{reason.title}</span>
                              <span className="reason-desc">{reason.description}</span>
                            </div>
                            {isSelected && (
                              <div className="selected-check-indicator">
                                <CheckCircle2 size={16} color="#FF2B85" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Optional Custom Note */}
                    <div className="form-group-field" style={{ marginTop: '20px' }}>
                      <label className="field-label">Additional Note or Exact Location (Optional)</label>
                      <textarea
                        className="field-textarea"
                        placeholder="e.g. Parked in slot #14, gate #2, hazard lights blinking, or minor bump on bumper"
                        rows={2}
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                      />
                    </div>

                    {/* Optional Sender Mobile */}
                    <div className="form-group-field">
                      <label className="field-label">Your Mobile Number (Optional)</label>
                      <input 
                        type="tel"
                        className="field-input"
                        placeholder="e.g. 9876543210 (if you want owner to acknowledge or reply)"
                        value={senderPhone}
                        onChange={(e) => setSenderPhone(e.target.value)}
                      />
                      <span className="field-hint">CarFrnd keeps this confidential and only uses it to connect you if needed.</span>
                    </div>

                    {/* Submit CTA */}
                    <button 
                      type="submit" 
                      className="btn-primary full-w submit-alert-btn"
                      disabled={submittingAlert}
                    >
                      {submittingAlert ? (
                        <>
                          <RefreshCw size={18} className="spin-slow" />
                          <span>Dispatching Alert to Owner...</span>
                        </>
                      ) : (
                        <>
                          <Send size={18} />
                          <span>🚨 Dispatch Instant Alert to Owner</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  /* Success Confirmation Screen */
                  <div className="alert-success-view text-center">
                    <div className="success-icon-badge">
                      <CheckCircle2 size={54} color="#10B981" />
                    </div>
                    <h3>Alert Successfully Sent! 🎉</h3>
                    <p className="success-sub">
                      An instant high-priority notification has been dispatched to the vehicle owner for <strong>{verifiedVehicle?.maskedReg || verifiedVehicle?.regNumber}</strong>.
                    </p>

                    <div className="dispatched-summary-card">
                      <div className="summary-row">
                        <span className="s-label">Reported Reason:</span>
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
                        <span className="s-val text-green">● Owner Alerted via SMS / Dashboard</span>
                      </div>
                    </div>

                    <p className="thank-you-note">
                      Thank you for being a responsible and considerate citizen!
                    </p>

                    <div className="btn-group-dual" style={{ marginTop: '20px' }}>
                      <button className="btn-secondary" onClick={handleResetAlert}>
                        Report Another Issue
                      </button>
                      <button className="btn-primary flex-1" onClick={() => onNavigate('home')}>
                        Back to Home
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Masked Phone Call Flow */}
            {activeTab === 'call' && (
              <div className="bystander-action-card glass-card simple-contact-card">
                {/* 1. IDLE / FORM STATE */}
                {(callState === 'idle' || callState === 'initiating') && (
                  <div className="simple-contact-inner">
                    {/* Brand Line Header */}
                    <div className="simple-brand-row">
                      <span className="simple-brand-line" />
                      <div className="simple-brand-logo">
                        <Car size={22} color="#FF2B85" strokeWidth={2.4} />
                        <span className="simple-brand-word">CarFrnd<sup className="simple-tm">™</sup></span>
                      </div>
                      <span className="simple-brand-line" />
                    </div>

                    <h2 className="simple-contact-title">Contact the Vehicle Owner</h2>
                    <p className="simple-contact-sub">
                      Enter your mobile number to connect privately.
                    </p>

                    {/* Caller Phone Input Form */}
                    <form onSubmit={handleInitiateCall} className="simple-call-form" noValidate>
                      <div className="simple-phone-input-wrap">
                        <div className="simple-country-pill">
                          <span className="flag-icon">🇮🇳</span>
                          <span className="code-text">+91</span>
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          className="text-input simple-phone-field"
                          placeholder="98765 43210"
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

                      {/* Soft Mint Privacy Shield Card */}
                      <div className="simple-privacy-box">
                        <div className="simple-privacy-icon">
                          <ShieldCheck size={24} color="#15803D" />
                        </div>
                        <div className="simple-privacy-copy">
                          <strong>Your number stays private</strong>
                          <span>Neither you nor the vehicle owner will see each other's personal phone number.</span>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="btn-primary full-w simple-connect-btn"
                        disabled={callState === 'initiating'}
                      >
                        {callState === 'initiating' ? (
                          <>
                            <RefreshCw size={18} className="spin-slow" />
                            <span>Connecting Securely...</span>
                          </>
                        ) : (
                          <>
                            <PhoneCall size={19} />
                            <span>Connect Securely</span>
                          </>
                        )}
                      </button>

                      {/* How the connection works guide */}
                      <div className="simple-how-box">
                        <div className="simple-how-left">
                          <h4 className="simple-how-heading">How the connection works</h4>
                          <div className="simple-how-steps">
                            <div className="simple-how-step">
                              <div className="simple-how-marker">
                                <span className="simple-how-num">1</span>
                                <span className="simple-how-dash" />
                              </div>
                              <div className="simple-how-text">
                                Tap <strong>Connect Securely.</strong>
                              </div>
                            </div>
                            <div className="simple-how-step">
                              <div className="simple-how-marker">
                                <span className="simple-how-num">2</span>
                                <span className="simple-how-dash" />
                              </div>
                              <div className="simple-how-text">
                                Answer the incoming call from <strong>CarFrnd.</strong>
                              </div>
                            </div>
                            <div className="simple-how-step">
                              <div className="simple-how-marker">
                                <span className="simple-how-num">3</span>
                              </div>
                              <div className="simple-how-text">
                                Stay on the line while <strong>CarFrnd</strong> connects you to the vehicle owner.
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="simple-how-phone-wrap" aria-hidden="true">
                          <svg width="78" height="114" viewBox="0 0 88 124" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M62 12L66 4M72 16L79 11M75 24L83 23" stroke="#1E1B4B" strokeWidth="2.2" strokeLinecap="round" />
                            <g transform="rotate(6 44 68)">
                              <rect x="12" y="16" width="60" height="98" rx="13" fill="#4C1D95" />
                              <rect x="16" y="21" width="52" height="88" rx="9.5" fill="#FFFFFF" />
                              <rect x="33" y="24" width="18" height="3" rx="1.5" fill="#E2E8F0" />
                              <circle cx="42" cy="43" r="11.5" fill="#22C55E" />
                              <path
                                d="M38.2 38.6C37.9 38.9 37.5 39.6 37.6 40.3C37.9 42.3 39.4 44.3 41.2 45.6C42.3 46.4 43.4 46.8 44.2 46.9C44.9 47 45.6 46.6 45.9 46.3L46.7 45.5C47 45.2 47 44.7 46.6 44.4L45.1 43.3C44.8 43.1 44.4 43.1 44.1 43.4L43.5 44C42.3 43.4 41.3 42.4 40.7 41.2L41.3 40.6C41.6 40.3 41.6 39.9 41.4 39.6L40.3 38.1C40 37.7 39.5 37.7 39.2 38L38.2 38.6Z"
                                fill="#FFFFFF"
                              />
                              <text x="42" y="68" textAnchor="middle" fill="#0F172A" fontSize="8" fontWeight="700" fontFamily="system-ui, sans-serif">
                                Incoming call
                              </text>
                              <text x="42" y="79" textAnchor="middle" fill="#0F172A" fontSize="8" fontWeight="700" fontFamily="system-ui, sans-serif">
                                from
                              </text>
                              <text x="42" y="92" textAnchor="middle" fill="#FF2B85" fontSize="9.5" fontWeight="900" fontFamily="system-ui, sans-serif">
                                CarFrnd
                              </text>
                            </g>
                          </svg>
                        </div>
                      </div>

                      <div className="simple-duration-footer">
                        <div className="simple-duration-head">
                          <Clock size={16} color="#475569" />
                          <span className="simple-duration-sep">|</span>
                          <strong>Call duration: Up to 90 seconds</strong>
                        </div>
                        <p className="simple-duration-note">
                          The call automatically disconnects after 90 seconds.
                        </p>
                      </div>
                    </form>
                  </div>
                )}

                {/* 2. RINGING STATE: Exotel is dialing bystander */}
                {callState === 'ringing' && (
                  <div className="text-center call-ringing-view">
                    <div className="call-pulse-ring-wrap">
                      <div className="pulse-ring-anim"></div>
                      <div className="pulse-ring-anim delay-1"></div>
                      <div className="call-ringing-circle">
                        <PhoneCall size={42} color="#FFFFFF" className="shake-anim" />
                      </div>
                    </div>

                    <h3 className="ringing-title">Incoming Call on Your Phone!</h3>
                    <p className="ringing-sub">
                      Our Exotel telecom bridge is dialing your mobile now.
                    </p>

                    <div className="virtual-caller-id-card">
                      <span className="vc-label">Incoming Call From</span>
                      <div className="vc-number-row">
                        <span className="vc-badge">CarFrnd Line</span>
                        <strong className="vc-number">09513886363</strong>
                      </div>
                      <p className="vc-hint">
                        Pick up your phone when it rings to be connected to the owner of <strong>{verifiedVehicle?.regNumber || tagData?.vehicle?.maskedReg}</strong>. Max call duration: <strong>{callData?.timeLimitSeconds || 90}s</strong> (auto-disconnects).
                      </p>
                    </div>

                    <div className="call-timeline-steps">
                      <div className="t-step active">
                        <CheckCircle2 size={16} color="#10B981" />
                        <span>Dialing your mobile (+91 {callerPhone.slice(0, 2)}*** ***{callerPhone.slice(-2)})</span>
                      </div>
                      <div className="t-step active pulse-step">
                        <RefreshCw size={14} className="spin-slow" color="#FF2B85" />
                        <span>Waiting for you to answer...</span>
                      </div>
                      <div className="t-step pending">
                        <div className="t-dot"></div>
                        <span>Bridging with vehicle owner</span>
                      </div>
                    </div>

                    <div className="btn-group-dual" style={{ marginTop: '24px' }}>
                      <button 
                        className="btn-secondary"
                        onClick={() => {
                          handleResetCall();
                          setActiveTab('message');
                        }}
                      >
                        <Send size={16} /> Send SMS Alert Instead
                      </button>
                      <button 
                        className="btn-outline-cancel"
                        onClick={handleResetCall}
                      >
                        Cancel Call
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. CONNECTED STATE */}
                {callState === 'connected' && (
                  <div className="text-center call-connected-view">
                    <div className="connected-icon-circle">
                      <PhoneCall size={44} color="#10B981" />
                    </div>
                    <h3 className="connected-title">Voice Bridge Connected</h3>
                    <p className="connected-sub">
                      You are now connected privately with the driver of <strong>{verifiedVehicle?.regNumber || tagData?.vehicle?.maskedReg || `Sticker #${tagData?.sticker_id || effectiveToken}`}</strong>.
                    </p>
                    {callData?.message && (
                      <p className="call-explain-text" style={{ marginBottom: '12px' }}>
                        {callData.message} {callData.callSid ? `(Call ID: ${callData.callSid})` : ''}
                      </p>
                    )}
                    <div className="call-in-progress-badge">
                      <span className="live-dot"></span>
                      <span>Call in Progress • 100% Masked</span>
                    </div>

                    <div style={{ marginTop: '24px' }}>
                      <button className="btn-primary full-w" onClick={handleResetCall}>
                        End / Finished
                      </button>
                    </div>
                  </div>
                )}

                {/* 4. ENDED STATE */}
                {callState === 'ended' && (
                  <div className="text-center call-ended-view">
                    <div className="ended-icon-circle">
                      <CheckCircle2 size={46} color="#10B981" />
                    </div>
                    <h3>Masked Call Completed</h3>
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

                {/* 5. FAILED / UNANSWERED STATE */}
                {callState === 'failed' && (
                  <div className="text-center call-failed-view">
                    <div className="failed-icon-circle">
                      <AlertTriangle size={44} color="#F59E0B" />
                    </div>
                    <h3>Call Unanswered or Busy</h3>
                    <p className="call-explain-text">
                      The phone call could not be completed. You can send an instant high-priority SMS alert so the driver gets notified immediately!
                    </p>

                    <div className="btn-group-dual" style={{ marginTop: '20px' }}>
                      <button 
                        className="btn-primary flex-1"
                        onClick={() => {
                          handleResetCall();
                          setActiveTab('message');
                        }}
                      >
                        <Send size={16} /> Send SMS Alert Now
                      </button>
                      <button className="btn-secondary" onClick={handleResetCall}>
                        Retry Call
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
          min-height: 100vh;
          background: #F8FAFC;
          padding-top: 80px;
          padding-bottom: 60px;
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
          padding: 20px 10px;
        }

        .success-icon-badge {
          display: flex;
          justify-content: center;
          margin-bottom: 14px;
        }

        .alert-success-view h3 {
          font-size: 1.35rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 8px;
        }

        .success-sub {
          font-size: 0.92rem;
          color: #475569;
          margin-bottom: 20px;
        }

        .dispatched-summary-card {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 14px;
          padding: 16px;
          text-align: left;
          margin-bottom: 20px;
        }

        .summary-row {
          display: flex;
          justify-content: space-between;
          padding: 6px 0;
          font-size: 0.88rem;
          border-bottom: 1px dashed #E2E8F0;
        }

        .summary-row:last-child {
          border-bottom: none;
        }

        .s-label {
          color: #64748B;
          font-weight: 600;
        }

        .s-val {
          color: #0F172A;
          font-weight: 700;
        }

        .text-green {
          color: #10B981 !important;
        }

        .thank-you-note {
          font-size: 0.88rem;
          font-weight: 600;
          color: #64748B;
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

        /* Clean Simplified Contact Card (Image 3 layout) */
        .scan-simple-mode {
          max-width: 440px;
          margin: 12px auto 0;
        }

        .simple-contact-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 26px;
          padding: 28px 24px 24px;
          box-shadow: 0 18px 40px -14px rgba(15, 23, 42, 0.12);
        }

        .simple-contact-inner {
          text-align: center;
        }

        .simple-brand-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 14px;
          margin-bottom: 18px;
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
          gap: 7px;
        }

        .simple-brand-word {
          font-size: 1.35rem;
          font-weight: 900;
          font-style: italic;
          color: #0F172A;
          letter-spacing: -0.02em;
        }

        .simple-tm {
          font-size: 0.56rem;
          font-style: normal;
          font-weight: 800;
          color: #64748B;
          margin-left: 1px;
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
          font-size: 0.96rem;
          color: #475569;
          margin: 0 0 22px 0;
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
          margin-top: 18px;
          padding: 15px 20px;
          border-radius: 14px;
          font-size: 1.06rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          box-shadow: 0 10px 24px rgba(255, 43, 133, 0.28);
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
            padding-top: 66px;
            padding-bottom: 92px;
          }
          .scan-main-content {
            padding: 10px 12px;
          }
          .simple-contact-card {
            padding: 22px 16px 20px;
            border-radius: 22px;
          }
          .simple-contact-title {
            font-size: 1.38rem;
          }
          .simple-contact-sub {
            font-size: 0.9rem;
            margin-bottom: 18px;
          }
          .simple-country-pill {
            padding: 12px 11px 12px 13px;
            font-size: 0.94rem;
          }
          .simple-phone-field {
            padding: 12px 12px;
            font-size: 1.02rem;
          }
          .simple-how-box {
            padding: 14px 10px 12px 12px;
            gap: 6px;
          }
          .simple-how-heading {
            font-size: 0.92rem;
          }
          .simple-how-text {
            font-size: 0.77rem;
          }
          .simple-how-phone-wrap svg {
            width: 68px;
            height: 100px;
          }
        }
      `}</style>
    </div>
  );
}
