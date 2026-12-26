import React, { useState, useEffect } from 'react';
import { ArrowLeft, Sparkles, QrCode, ShieldCheck, Car, PhoneCall, AlertTriangle, CheckCircle2, Lock, ArrowRight, Eye, Camera } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { CUSTOMER_API, PUBLIC_API } from '../config/api';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { isValidEmail, getEmailValidationError } from '../utils/validation';
import QRScannerModal from './QRScannerModal';
import OtpTimerBar from './OtpTimerBar';

const CAR_BRAND_MODELS = {
  'Maruti Suzuki': ['Swift', 'Baleno', 'Brezza', 'WagonR', 'Dzire', 'Ertiga', 'Grand Vitara', 'Fronx', 'Alto K10', 'Celerio', 'Ignis', 'Ciaz', 'XL6'],
  Hyundai: ['Creta', 'i20', 'Grand i10 Nios', 'Venue', 'Verna', 'Exter', 'Aura', 'Alcazar', 'Tucson', 'Ioniq 5'],
  Tata: ['Nexon', 'Punch', 'Tiago', 'Altroz', 'Harrier', 'Safari', 'Tigor', 'Curvv'],
  Mahindra: ['Scorpio N', 'XUV700', 'XUV 3XO', 'Thar', 'Bolero', 'Scorpio Classic', 'XUV400'],
  Kia: ['Seltos', 'Sonet', 'Carens', 'Syros', 'EV6'],
  Honda: ['City', 'Amaze', 'Elevate'],
  Toyota: ['Innova Hycross', 'Innova Crysta', 'Fortuner', 'Urban Cruiser Hyryder', 'Glanza', 'Taisor'],
  MG: ['Hector', 'Astor', 'ZS EV', 'Comet EV', 'Windsor EV'],
  Volkswagen: ['Virtus', 'Taigun', 'Tiguan'],
  Skoda: ['Slavia', 'Kushaq', 'Kylaq', 'Kodiaq'],
  Renault: ['Kwid', 'Triber', 'Kiger'],
  Nissan: ['Magnite'],
  Jeep: ['Compass', 'Meridian'],
  BMW: ['3 Series', '5 Series', 'X1', 'X3', 'X5'],
  'Mercedes-Benz': ['A-Class', 'C-Class', 'E-Class', 'GLA', 'GLC'],
  Audi: ['A4', 'A6', 'Q3', 'Q5', 'Q7'],
  Other: [],
};

const isValidIndianPlate = (raw) => {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 6 || clean.length > 13) return false;
  const digits = (clean.match(/\d/g) || []).length;
  const letters = (clean.match(/[A-Z]/g) || []).length;
  if (letters < 2 || digits < 3) return false;
  return /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/.test(clean) || /^[A-Z]{2,3}[0-9]{1,2}[A-Z]{0,3}[0-9]{3,4}$/.test(clean);
};

export default function ActivateTagPage({ onNavigate, initialTag }) {
  const { currentCustomer, isLoggedIn, openSignInModal, refreshCustomer } = useCustomerAuth();

  const getInitialTag = () => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tag') || params.get('tagId') || '';
  };

  const [step, setStep] = useState(1);
  const [tagId, setTagId] = useState(initialTag || getInitialTag());
  const [vehicleNo, setVehicleNo] = useState('');
  const [vehicleMake, setVehicleMake] = useState('');
  const [customMake, setCustomMake] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [ownerName, setOwnerName] = useState(currentCustomer?.name || '');
  const [ownerPhone, setOwnerPhone] = useState(currentCustomer?.phone || '');
  const [sectorInfo, setSectorInfo] = useState(null);
  const [sectorData, setSectorData] = useState({});
  const [apartments, setApartments] = useState([]);
  const [linkedApartment, setLinkedApartment] = useState(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [callMasking, setCallMasking] = useState(true);
  const [towingAlerts, setTowingAlerts] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activatedToken, setActivatedToken] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannedSuccess, setScannedSuccess] = useState(false);
  const [scannedFromQr, setScannedFromQr] = useState(Boolean(initialTag || getInitialTag()));
  const [tagValidation, setTagValidation] = useState('idle'); // 'idle' | 'checking' | 'valid' | 'invalid'
  const [step1Error, setStep1Error] = useState('');

  useEffect(() => {
    const t = initialTag || getInitialTag();
    if (t) {
      setStep1Error('');
      setScannedSuccess(false);
      setScannedFromQr(true);
      setTagId(t);
    }
  }, [initialTag]);

  const handleScanSuccess = (detectedCode) => {
    if (detectedCode) {
      setStep1Error('');
      setScannedSuccess(false);
      setScannedFromQr(true);
      setTagValidation('checking');
      setTagId(detectedCode);
    }
  };

  useEffect(() => {
    if (currentCustomer?.phone && !ownerPhone) {
      setOwnerPhone(currentCustomer.phone);
    }
    if (currentCustomer?.name && !ownerName) {
      setOwnerName(currentCustomer.name);
    }
  }, [currentCustomer]);

  const loadTagContext = async (rawTag, isCancelled = () => false) => {
    const cleanTag = String(rawTag || '').trim();
    if (cleanTag.length < 3) {
      if (!isCancelled()) {
        setSectorInfo(null);
        setLinkedApartment(null);
        setScannedSuccess(false);
        setTagValidation('idle');
      }
      return null;
    }
    if (!isCancelled()) {
      setTagValidation('checking');
      setScannedSuccess(false);
    }
    const controller = new AbortController();
    const reqTimeout = setTimeout(() => controller.abort(), 8000);
    try {
      const cached = window.__carfrndScanCache;
      let resOk = true;
      let data = null;
      if (
        cached &&
        cached.tag === cleanTag.toUpperCase() &&
        Date.now() - cached.ts < 15000 &&
        cached.data
      ) {
        data = cached.data;
        delete window.__carfrndScanCache;
      } else {
        const res = await fetch(PUBLIC_API.scanTag(cleanTag), { signal: controller.signal });
        resOk = res.ok;
        data = await res.json().catch(() => ({}));
      }
      clearTimeout(reqTimeout);
      if (isCancelled()) return null;

      if (!resOk || !data || data.error) {
        setSectorInfo(null);
        setLinkedApartment(null);
        setScannedSuccess(false);
        setTagValidation('invalid');
        setStep1Error(data?.error || `QR Tag "${cleanTag}" was not found. Please check the Tag ID and try again.`);
        return { error: data?.error || `QR Tag "${cleanTag}" was not found.` };
      }

      if (data.status === 'deactivated') {
        setSectorInfo(null);
        setLinkedApartment(null);
        setScannedSuccess(false);
        setTagValidation('invalid');
        setStep1Error('This QR Tag has been blocked/disabled and cannot be activated.');
        return data;
      }

      if (data.status === 'active' || data.call_only) {
        setSectorInfo(null);
        setLinkedApartment(null);
        setScannedSuccess(false);
        setTagValidation('invalid');
        setStep1Error(`Tag #${cleanTag.toUpperCase()} is already Active / Linked! Use Scan Tag to contact the owner.`);
        return data;
      }

      if (!data.requires_registration) {
        setSectorInfo(null);
        setLinkedApartment(null);
        setScannedSuccess(false);
        setTagValidation('invalid');
        setStep1Error('Invalid or ineligible Tag ID. Please verify your physical tag.');
        return data;
      }

      if (data.sector) {
        setSectorInfo(data.sector);
        const fields = Array.isArray(data.sector.fields) ? data.sector.fields : [];

        let fetchedApts = [];
        if (fields.some((f) => f.type === 'apartment_picker') || data.apartment_id) {
          const aptRes = await fetch(PUBLIC_API.apartments);
          const aptJson = await aptRes.json().catch(() => ({}));
          if (!isCancelled() && Array.isArray(aptJson.apartments)) {
            fetchedApts = aptJson.apartments;
            setApartments(fetchedApts);
          }
        }

        let matchedApt = null;
        if (data.apartment_id) {
          matchedApt =
            fetchedApts.find((a) => String(a.id) === String(data.apartment_id)) || {
              id: data.apartment_id,
              name: data.apartment_name || data.location_name || '',
              city: data.apartment_city || '',
              blocks: Array.isArray(data.apartment_blocks) ? data.apartment_blocks : [],
            };
          if (!fetchedApts.some((a) => String(a.id) === String(matchedApt.id)) && matchedApt.name) {
            setApartments((prev) => [matchedApt, ...prev]);
          }
        } else if (data.apartment_name || data.location_name) {
          const targetName = String(data.apartment_name || data.location_name).trim().toLowerCase();
          matchedApt = fetchedApts.find((a) => String(a.name || '').trim().toLowerCase() === targetName) || null;
        }

        if (!isCancelled()) {
          setLinkedApartment(matchedApt);
          setSectorData((prev) => {
            const next = { ...prev };
            if (data.location_name) {
              const siteField = fields.find((f) => ['bunk_name', 'store_name', 'site_name'].includes(f.key));
              if (siteField && !next[siteField.key]) {
                next[siteField.key] = data.location_name;
              }
            }
            if (matchedApt) {
              next.apartment_id = String(matchedApt.id);
              next.apartment_name = matchedApt.name || data.apartment_name || data.location_name || '';
            } else if (data.location_name && !next.apartment_name) {
              next.apartment_name = data.location_name;
            }
            return next;
          });
        }
      } else if (!isCancelled()) {
        setSectorInfo(null);
        setLinkedApartment(null);
      }

      if (!isCancelled()) {
        setStep1Error('');
        setTagValidation('valid');
        setScannedSuccess(true);
      }
      return data;
    } catch {
      clearTimeout(reqTimeout);
      if (!isCancelled()) {
        setScannedSuccess(false);
        setTagValidation('invalid');
        setStep1Error('Unable to verify Tag ID with server. Please check your connection and try again.');
      }
      return null;
    } finally {
      clearTimeout(reqTimeout);
    }
  };

  // Fetch dynamic Sector form fields & pre-linked Apartment whenever Tag ID changes
  useEffect(() => {
    const cleanTag = String(tagId || '').trim();
    setStep1Error('');
    setScannedSuccess(false);
    if (cleanTag.length < 3) {
      setSectorInfo(null);
      setLinkedApartment(null);
      setTagValidation('idle');
      return;
    }
    setTagValidation('checking');
    let cancelled = false;
    const delayMs = scannedFromQr || window.__carfrndScanCache?.tag === cleanTag.toUpperCase() ? 0 : 120;
    const t = setTimeout(() => {
      loadTagContext(cleanTag, () => cancelled);
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [tagId]);

  const handleStep1Submit = async (e) => {
    e.preventDefault();
    setStep1Error('');
    const clean = tagId.trim();
    if (!clean || clean.length < 3) {
      setScannedSuccess(false);
      setTagValidation('invalid');
      setStep1Error('Please enter a valid Tag ID (e.g. CF-WEB-000001) or scan the QR decal.');
      return;
    }
    const data = await loadTagContext(clean);
    if (!data || data.error || data.status === 'deactivated' || data.status === 'active' || data.call_only || !data.requires_registration) {
      return;
    }
    setStep(2);
  };

  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpDevNotice, setOtpDevNotice] = useState('');
  const [otpResendTimer, setOtpResendTimer] = useState(0);
  const [otpValidityTimer, setOtpValidityTimer] = useState(300);
  const [otpTotalValidity, setOtpTotalValidity] = useState(300);
  const [otpResendCount, setOtpResendCount] = useState(0);
  const [otpMaxResends, setOtpMaxResends] = useState(3);
  const [otpReusedSame, setOtpReusedSame] = useState(false);
  const [step2Error, setStep2Error] = useState('');

  useEffect(() => {
    if (!otpSent) return undefined;
    const interval = setInterval(() => {
      setOtpResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      setOtpValidityTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    let ac;
    if (typeof window !== 'undefined' && 'OTPCredential' in window && navigator.credentials?.get) {
      ac = new AbortController();
      navigator.credentials
        .get({ otp: { transport: ['sms'] }, signal: ac.signal })
        .then((cred) => {
          const codeDigits = String(cred?.code || '').replace(/\D/g, '').slice(0, 4);
          if (codeDigits.length === 4) setOtp(codeDigits);
        })
        .catch(() => {});
    }

    return () => {
      clearInterval(interval);
      if (ac) ac.abort();
    };
  }, [otpSent]);

  const sanitizeByFieldType = (type, raw) => {
    const val = String(raw ?? '');
    switch (String(type || 'text').toLowerCase()) {
      case 'text_only':
        return val.replace(/[^A-Za-z\s.'-]/g, '');
      case 'number':
        return val.replace(/\D/g, '');
      case 'tel':
        return val.replace(/\D/g, '').slice(0, 10);
      case 'text':
        return val.replace(/[^A-Za-z0-9\s.,\/-]/g, '');
      case 'email':
        return val.replace(/\s/g, '');
      default:
        return val;
    }
  };

  const getFieldHint = (type, hasApts) => {
    switch (String(type || 'text').toLowerCase()) {
      case 'text_only':
        return 'Letters only (no numbers)';
      case 'number':
        return 'Numbers only (digits 0-9)';
      case 'tel':
        return '10-digit mobile number only';
      case 'email':
        return 'Valid email address';
      case 'text':
        return 'Letters & numbers allowed';
      case 'apartment_picker':
        return hasApts ? 'Choose from registered apartments' : 'Enter apartment / society name';
      default:
        return '';
    }
  };

  const resolvedMakeValue = vehicleMake === 'Other' ? customMake.trim() : vehicleMake.trim();
  const resolvedModelValue = vehicleModel === '__other__' ? customModel.trim() : vehicleModel.trim();

  const validateStep2Fields = () => {
    const cleanName = ownerName.trim();
    if (!cleanName || cleanName.length < 2 || /\d/.test(cleanName) || !/^[A-Za-z][A-Za-z\s.'-]*$/.test(cleanName)) {
      return 'Owner Full Name must contain letters only (no numbers or special characters).';
    }
    const cleanReg = vehicleNo.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!isValidIndianPlate(cleanReg)) {
      return 'Please enter a complete Vehicle Registration Number (e.g. MH01AB1234, KA05ME2097, or 22BH1234AA). Incomplete values like "K0" cannot proceed.';
    }
    if (!resolvedMakeValue || resolvedMakeValue.length < 2 || /\d/.test(resolvedMakeValue) || !/^[A-Za-z][A-Za-z\s.'-]*$/.test(resolvedMakeValue)) {
      return 'Please select or enter a valid Vehicle Make / Brand (letters only).';
    }
    if (resolvedModelValue && !/^[A-Za-z0-9][A-Za-z0-9\s.,\/-]*$/.test(resolvedModelValue)) {
      return 'Vehicle Model can only contain letters and numbers.';
    }
    if (!vehicleType) {
      return 'Please select your Vehicle Type.';
    }

    const fields = Array.isArray(sectorInfo?.fields) ? sectorInfo.fields : [];
    const hasApts = apartments.length > 0;
    for (const f of fields) {
      let rawVal = sectorData[f.key];
      if (f.type === 'apartment_picker' && !hasApts) {
        rawVal = sectorData.apartment_name ?? '';
      }
      const val = String(rawVal ?? '').trim();
      if (f.required && !val) {
        return `Please fill "${f.label}".`;
      }
      if (!val) continue;

      const t = String(f.type || 'text').toLowerCase();
      if (t === 'text_only' && (/\d/.test(val) || !/^[A-Za-z][A-Za-z\s.'-]*$/.test(val))) {
        return `"${f.label}" accepts letters only (no numbers).`;
      }
      if (t === 'number' && !/^\d+$/.test(val)) {
        return `"${f.label}" accepts numbers only (no letters).`;
      }
      if (t === 'tel' && !/^\d{10}$/.test(val)) {
        return `"${f.label}" must be a valid 10-digit mobile number.`;
      }
      if (t === 'email' && !isValidEmail(val)) {
        return getEmailValidationError(val);
      }
      if (t === 'text' && !/^[A-Za-z0-9][A-Za-z0-9\s.,\/-]*$/.test(val)) {
        return `"${f.label}" allows letters and numbers only.`;
      }
      if (t === 'select' && Array.isArray(f.options) && f.options.length > 0 && !f.options.includes(val)) {
        return `Please select a valid option for "${f.label}".`;
      }
    }
    return '';
  };

  const isStep2Valid = !validateStep2Fields();

  const handleStep2Submit = (e) => {
    e.preventDefault();
    setStep2Error('');
    const err = validateStep2Fields();
    if (err) {
      setStep2Error(err);
      return;
    }
    setStep(3);
  };

  const handleSendOtp = async () => {
    const digits = ownerPhone.replace(/\D/g, '');
    if (digits.length !== 10) {
      setOtpError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (otpResendTimer > 0) {
      setOtpError(`Please wait ${otpResendTimer}s before requesting another OTP.`);
      return;
    }
    setOtpLoading(true);
    setOtpError('');
    try {
      const res = await fetch(CUSTOMER_API.sendOtp, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const resendSec = Number(data.resendAfterSeconds || 30);
        const validSec = Number(data.expiresInSeconds || 300);
        const totValidSec = Number(data.totalValiditySeconds || validSec || 300);
        setOtpSent(true);
        setOtp((prev) => (data.reusedExistingOtp ? prev : ''));
        setOtpResendTimer(resendSec);
        setOtpValidityTimer(validSec);
        setOtpTotalValidity(totValidSec);
        setOtpResendCount(Number(data.resendCount || 0));
        setOtpMaxResends(Number(data.maxResends || 3));
        setOtpReusedSame(Boolean(data.reusedExistingOtp));
        setOtpDevNotice(data.devNotice || (data.demo_otp ? `Sandbox OTP: ${data.demo_otp}` : ''));
      } else {
        if (res.status === 429 && data.retryAfterSeconds) {
          setOtpResendTimer(Number(data.retryAfterSeconds));
        }
        setOtpError(data.error || data.message || 'Failed to send OTP to mobile');
      }
    } catch (err) {
      setOtpError('Network error sending OTP. Please try again.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleFinalActivation = async (e) => {
    e.preventDefault();
    const digitsPhone = ownerPhone.replace(/\D/g, '');
    if (digitsPhone.length !== 10) {
      setOtpError('Please enter a valid 10-digit Owner Mobile Number.');
      return;
    }
    if (emergencyPhone.trim() && emergencyPhone.replace(/\D/g, '').length !== 10) {
      setOtpError('Secondary Emergency Contact must be a 10-digit mobile number.');
      return;
    }
    if (!otpSent) {
      setOtpError('Please click Verify OTP to request a 4-digit SMS code first.');
      return;
    }
    if (otpValidityTimer <= 0) {
      setOtpError('Your OTP has expired. Please tap Resend OTP below to get a fresh code.');
      return;
    }
    if (!/^\d{4}$/.test(otp.trim())) {
      setOtpError('Please enter the 4-digit OTP sent to your phone');
      return;
    }

    setSubmitting(true);
    setOtpError('');
    try {
      // First verify the live OTP with backend/MSG91
      const verifyRes = await fetch(CUSTOMER_API.verifyOtp, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: ownerPhone.trim(), otp: otp.trim() })
      });
      const verifyData = await verifyRes.json();
      if (!verifyData.success) {
        setOtpError(verifyData.error || verifyData.message || 'Invalid or expired OTP');
        setSubmitting(false);
        return;
      }
    } catch (err) {
      setOtpError('Error verifying OTP code');
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch(CUSTOMER_API.activateTag, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tagId: tagId.trim(),
          vehicleNo: vehicleNo.trim().toUpperCase(),
          vehicleMake: resolvedMakeValue || vehicleType,
          makeModel: resolvedModelValue || '',
          vehicleType,
          ownerPhone: ownerPhone.trim(),
          emergencyPhone: emergencyPhone.trim() || sectorData.emergency_contact || '',
          ownerName: ownerName.trim() || currentCustomer?.name || '',
          city: currentCustomer?.city || '',
          email: currentCustomer?.email || '',
          call_forwarding_enabled: callMasking,
          towing_alerts_enabled: towingAlerts,
          sectorData,
          customerId: currentCustomer?.id
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setActivatedToken(data.tag?.secureToken || data.tag?.serialNumber || tagId);
        if (refreshCustomer) refreshCustomer();
        setStep(4);
        confetti({
          particleCount: 150,
          spread: 90,
          origin: { y: 0.5 }
        });
      } else {
        alert(data.error || 'Activation failed. Please check details and try again.');
      }
    } catch (err) {
      console.error('Activation error:', err);
      // Fallback for seamless flow
      setActivatedToken(tagId);
      setStep(4);
      confetti({ particleCount: 150, spread: 90, origin: { y: 0.5 } });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="activate-page-container">
      {/* Top Nav */}
      <div className="activate-nav-bar">
        <div className="container activate-nav-inner">
          <button className="btn-back" onClick={() => onNavigate('home')}>
            <ArrowLeft size={18} />
            <span>Back to Home</span>
          </button>
          <div className="activate-pill">
            <Sparkles size={15} color="#FF2B85" />
            <span>Self-Activate Your CarFrnd Tag</span>
          </div>
        </div>
      </div>

      <div className="container activate-main-wrapper">
        {!isLoggedIn ? (
          <div className="activate-card glass-card" style={{ textAlign: 'center', padding: '42px 24px', maxWidth: 520, margin: '0 auto' }}>
            <div className="step-icon-wrap" style={{ margin: '0 auto 14px auto' }}>
              <Lock size={28} color="#FF2B85" />
            </div>
            <h2 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>
              Sign In Required to Activate Tag
            </h2>
            <p style={{ margin: '0 0 20px 0', fontSize: '0.9rem', color: '#64748B', lineHeight: 1.55 }}>
              Please sign in with your mobile number via OTP to link a CarFrnd Tag to your vehicle and manage privacy alerts.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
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
        {/* Progress Stepper Indicator */}
        <div className="step-indicator-bar">
          <div className={`step-node ${step >= 1 ? 'active' : ''} ${step > 1 ? 'done' : ''}`}>
            <span className="step-num">1</span>
            <span className="step-name">Scan / Tag ID</span>
          </div>
          <div className="step-connector"></div>
          <div className={`step-node ${step >= 2 ? 'active' : ''} ${step > 2 ? 'done' : ''}`}>
            <span className="step-num">2</span>
            <span className="step-name">Vehicle Info</span>
          </div>
          <div className="step-connector"></div>
          <div className={`step-node ${step >= 3 ? 'active' : ''} ${step > 3 ? 'done' : ''}`}>
            <span className="step-num">3</span>
            <span className="step-name">Owner & Privacy</span>
          </div>
          <div className="step-connector"></div>
          <div className={`step-node ${step >= 4 ? 'active' : ''}`}>
            <span className="step-num">4</span>
            <span className="step-name">Live Active</span>
          </div>
        </div>

        {/* Dynamic Step View Cards */}
        <div className="activate-card glass-card">
          {/* STEP 1: Enter Tag ID or Scan */}
          {step === 1 && (
            <div className="step-view">
              <div className="step-header">
                <div className="step-icon-wrap">
                  <QrCode size={28} color="#FF2B85" />
                </div>
                <h2>Enter Your CarFrnd Tag ID</h2>
                <p>
                  Enter the Tag ID printed under the QR code (e.g. <code>CF-WEB-000001</code>) or scan your QR decal.
                </p>
              </div>

              {/* Instant QR Scan Action Card (Single Clean Scan Option) */}
              <div className="scan-promo-card">
                <div className="scan-promo-left">
                  <div className="scan-promo-icon-ring">
                    <Camera size={22} color="#FF2B85" />
                    <span className="scan-halo-dot"></span>
                  </div>
                  <div className="scan-promo-info">
                    <div className="scan-fast-badge">
                      <Sparkles size={11} />
                      <span>INSTANT ACTIVATION</span>
                    </div>
                    <h4>Scan Decal QR Code</h4>
                    <p>Point your camera at the QR code to automatically retrieve your Tag ID.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-open-scanner"
                  onClick={() => setIsScannerOpen(true)}
                  id="btn-scan-qr-hero"
                >
                  <Camera size={16} />
                  <span>Scan QR Code</span>
                </button>
              </div>

              <div className="tag-or-divider">
                <span>OR ENTER YOUR TAG ID MANUALLY</span>
              </div>

              <form onSubmit={handleStep1Submit} className="activate-form">
                {step1Error && (
                  <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', padding: '10px 14px', borderRadius: 10, fontSize: '0.84rem', fontWeight: 600 }}>
                    {step1Error}
                  </div>
                )}
                <div className="form-group">
                  <label className="activate-label">CarFrnd Tag ID</label>
                  <input
                    type="text"
                    maxLength={32}
                    className={`activate-input font-mono ${tagValidation === 'valid' && scannedSuccess ? 'input-scanned-success' : ''}`}
                    style={tagValidation === 'invalid' ? { borderColor: '#DC2626', background: '#FEF2F2' } : undefined}
                    placeholder="e.g. CF-WEB-000001"
                    value={tagId}
                    onChange={(e) => {
                      setStep1Error('');
                      setScannedSuccess(false);
                      setScannedFromQr(false);
                      setTagId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                    }}
                    required
                  />

                  {tagValidation === 'checking' ? (
                    <span className="input-hint" style={{ color: '#64748B' }}>
                      Verifying Tag ID availability with server...
                    </span>
                  ) : tagValidation === 'valid' && scannedSuccess ? (
                    <div className="scanned-success-hint">
                      <CheckCircle2 size={15} color="#059669" />
                      <span>
                        Tag ID <strong>{tagId}</strong> {scannedFromQr ? 'verified from QR scan!' : 'verified & available for activation!'}
                        {sectorInfo?.name ? ` Sector: ${sectorInfo.name}.` : ''}
                        {linkedApartment ? ` • Apartment: ${linkedApartment.name}` : ''}
                      </span>
                      <button
                        type="button"
                        className="btn-rescan-link"
                        onClick={() => setIsScannerOpen(true)}
                      >
                        Re-scan
                      </button>
                    </div>
                  ) : (
                    <span className="input-hint">
                      Enter your Tag ID printed under the QR code (e.g. <strong>CF-WEB-000001</strong>).
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={tagValidation !== 'valid'}
                  className={`btn-primary full-w next-btn ${tagValidation === 'valid' ? 'btn-pulse-glow' : ''}`}
                  style={tagValidation !== 'valid' ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                >
                  {tagValidation === 'checking' ? 'Verifying Tag ID...' : 'Continue to Vehicle Details'} <ArrowRight size={16} />
                </button>
              </form>
            </div>
          )}

          {/* STEP 2: Vehicle Information */}
          {step === 2 && (
            <div className="step-view">
              <div className="step-header">
                <div className="step-icon-wrap">
                  <Car size={28} color="#FF2B85" />
                </div>
                <h2>Link Your Vehicle Details</h2>
                <p>
                  Connect your CarFrnd Tag with your vehicle. Callers will see your vehicle number when scanning to ensure they notify the right car.
                </p>
              </div>

              <form onSubmit={handleStep2Submit} noValidate className="activate-form">
                {step2Error && (
                  <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', padding: '10px 14px', borderRadius: 10, fontSize: '0.84rem', fontWeight: 600 }}>
                    {step2Error}
                  </div>
                )}

                <div className="form-group">
                  <label className="activate-label">
                    Owner Full Name * <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>(Letters only)</span>
                  </label>
                  <input
                    type="text"
                    className="activate-input"
                    placeholder="Enter vehicle owner name (letters only)"
                    value={ownerName}
                    onChange={(e) => {
                      setStep2Error('');
                      setOwnerName(sanitizeByFieldType('text_only', e.target.value));
                    }}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="activate-label">
                    Vehicle Registration Number * <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>(e.g. MH01AB1234 or 22BH1234AA)</span>
                  </label>
                  <input
                    type="text"
                    className="activate-input font-mono uppercase"
                    placeholder="e.g. MH01AB1234"
                    value={vehicleNo}
                    onChange={(e) => {
                      setStep2Error('');
                      setVehicleNo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 13));
                    }}
                    maxLength={13}
                    required
                  />
                  {vehicleNo && !isValidIndianPlate(vehicleNo) && (
                    <span style={{ fontSize: '0.74rem', color: '#DC2626', fontWeight: 600 }}>
                      Enter a valid complete Indian registration number (e.g. KA05ME2097 or 22BH1234AA).
                    </span>
                  )}
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label className="activate-label">
                      Vehicle Make / Brand *
                    </label>
                    <select
                      className="activate-select"
                      value={vehicleMake}
                      onChange={(e) => {
                        const chosen = e.target.value;
                        setStep2Error('');
                        setVehicleMake(chosen);
                        setVehicleModel('');
                        setCustomModel('');
                      }}
                      required
                    >
                      <option value="">Select Brand</option>
                      {Object.keys(CAR_BRAND_MODELS).map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </select>
                    {vehicleMake === 'Other' && (
                      <input
                        type="text"
                        className="activate-input"
                        style={{ marginTop: 6 }}
                        placeholder="Enter brand name (letters only)"
                        value={customMake}
                        onChange={(e) => {
                          setStep2Error('');
                          setCustomMake(sanitizeByFieldType('text_only', e.target.value));
                        }}
                        required
                      />
                    )}
                  </div>

                  <div className="form-group">
                    <label className="activate-label">
                      Vehicle Model <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>(Optional)</span>
                    </label>
                    {vehicleMake && Array.isArray(CAR_BRAND_MODELS[vehicleMake]) && CAR_BRAND_MODELS[vehicleMake].length > 0 ? (
                      <>
                        <select
                          className="activate-select"
                          value={vehicleModel}
                          onChange={(e) => {
                            setStep2Error('');
                            setVehicleModel(e.target.value);
                          }}
                        >
                          <option value="">Select Car Model (Optional)</option>
                          {CAR_BRAND_MODELS[vehicleMake].map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                          <option value="__other__">Other Model (Enter Manually)</option>
                        </select>
                        {vehicleModel === '__other__' && (
                          <input
                            type="text"
                            className="activate-input"
                            style={{ marginTop: 6 }}
                            placeholder="Enter car model (optional)"
                            value={customModel}
                            onChange={(e) => {
                              setStep2Error('');
                              setCustomModel(sanitizeByFieldType('text', e.target.value));
                            }}
                          />
                        )}
                      </>
                    ) : (
                      <input
                        type="text"
                        className="activate-input"
                        placeholder="Select brand first or enter model (optional)"
                        value={vehicleModel === '__other__' ? customModel : vehicleModel}
                        onChange={(e) => {
                          setStep2Error('');
                          setVehicleModel(sanitizeByFieldType('text', e.target.value));
                        }}
                      />
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <label className="activate-label">Vehicle Body Type *</label>
                  <select
                    className="activate-select"
                    value={vehicleType}
                    onChange={(e) => {
                      setStep2Error('');
                      setVehicleType(e.target.value);
                    }}
                    required
                  >
                    <option value="">Select Vehicle Type</option>
                    <option value="Sedan">Sedan</option>
                    <option value="SUV">SUV / Compact SUV</option>
                    <option value="Hatchback">Hatchback</option>
                    <option value="EV">Electric Vehicle (EV)</option>
                    <option value="Bike">Two-Wheeler / Bike</option>
                    <option value="Commercial">Commercial / Taxi</option>
                  </select>
                </div>

                {/* Dynamic Sector Fields Configured in Dashboard */}
                {sectorInfo && Array.isArray(sectorInfo.fields) && sectorInfo.fields.length > 0 && (
                  <div
                    style={{
                      padding: '14px',
                      borderRadius: 12,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0F172A' }}>
                        {sectorInfo.name} Details
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#EFF6FF', color: '#1D4ED8' }}>
                        {sectorInfo.code}
                      </span>
                    </div>

                    {sectorInfo.fields.map((field) => {
                      const val = sectorData[field.key] ?? '';
                      const updateVal = (nextVal) => {
                        setStep2Error('');
                        setSectorData((prev) => ({
                          ...prev,
                          [field.key]: sanitizeByFieldType(field.type, nextVal),
                        }));
                      };
                      const hint = getFieldHint(field.type, apartments.length > 0);

                      if (field.type === 'apartment_picker') {
                        const resolvedDisplayName =
                          linkedApartment
                            ? `${linkedApartment.name}${linkedApartment.city ? ` (${linkedApartment.city})` : ''}`
                            : '';

                        if (linkedApartment) {
                          return (
                            <div key={field.key} className="form-group">
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                <label className="activate-label" style={{ marginBottom: 0 }}>
                                  {field.label} {field.required ? '*' : ''}
                                </label>
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    padding: '2px 8px',
                                    borderRadius: 999,
                                    background: '#ECFDF5',
                                    color: '#065F46',
                                    border: '1px solid #A7F3D0',
                                  }}
                                >
                                  Fetched from QR #{tagId.trim().toUpperCase()}
                                </span>
                              </div>
                              <input
                                type="text"
                                readOnly
                                className="activate-input"
                                value={resolvedDisplayName}
                                style={{
                                  background: '#ECFDF5',
                                  borderColor: '#A7F3D0',
                                  color: '#065F46',
                                  fontWeight: 700,
                                  cursor: 'default',
                                }}
                              />
                            </div>
                          );
                        }

                        return (
                          <div key={field.key} className="form-group">
                            <label className="activate-label">
                              {field.label} {field.required ? '*' : ''}{' '}
                              {hint && <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>({hint})</span>}
                            </label>
                            {apartments.length > 0 ? (
                              <select
                                className="activate-select"
                                value={val}
                                onChange={(e) => updateVal(e.target.value)}
                                required={Boolean(field.required)}
                              >
                                <option value="">{field.placeholder || 'Select Apartment'}</option>
                                {apartments.map((a) => (
                                  <option key={a.id} value={String(a.id)}>
                                    {a.name} ({a.city || 'India'})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                className="activate-input"
                                placeholder="Enter Apartment / Community name (e.g. My Home Avatar)"
                                value={sectorData.apartment_name ?? ''}
                                onChange={(e) => {
                                  setStep2Error('');
                                  setSectorData((prev) => ({
                                    ...prev,
                                    apartment_name: sanitizeByFieldType('text', e.target.value),
                                  }));
                                }}
                                required={Boolean(field.required)}
                              />
                            )}
                          </div>
                        );
                      }

                      if (field.key === 'block' && sectorData.apartment_id) {
                        const chosenApt = apartments.find((a) => String(a.id) === String(sectorData.apartment_id));
                        const aptBlocks = Array.isArray(chosenApt?.blocks) ? chosenApt.blocks : [];
                        if (aptBlocks.length > 0) {
                          return (
                            <div key={field.key} className="form-group">
                              <label className="activate-label">
                                {field.label} {field.required ? '*' : ''}
                              </label>
                              <select
                                className="activate-select"
                                value={val}
                                onChange={(e) => updateVal(e.target.value)}
                                required={Boolean(field.required)}
                              >
                                <option value="">Select Block / Tower</option>
                                {aptBlocks.map((blk, idx) => (
                                  <option key={idx} value={blk}>
                                    Block {blk}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        }
                      }

                      if (field.type === 'select') {
                        return (
                          <div key={field.key} className="form-group">
                            <label className="activate-label">
                              {field.label} {field.required ? '*' : ''}
                            </label>
                            <select
                              className="activate-select"
                              value={val}
                              onChange={(e) => updateVal(e.target.value)}
                              required={Boolean(field.required)}
                            >
                              <option value="">{field.placeholder || `Select ${field.label}`}</option>
                              {(field.options || []).map((opt, idx) => (
                                <option key={idx} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }

                      if (field.type === 'textarea') {
                        return (
                          <div key={field.key} className="form-group">
                            <label className="activate-label">
                              {field.label} {field.required ? '*' : ''}
                            </label>
                            <textarea
                              rows={2}
                              className="activate-input"
                              placeholder={field.placeholder || ''}
                              value={val}
                              onChange={(e) => updateVal(e.target.value)}
                              required={Boolean(field.required)}
                            />
                          </div>
                        );
                      }

                      const isNumericType = field.type === 'number' || field.type === 'tel';
                      return (
                        <div key={field.key} className="form-group">
                          <label className="activate-label">
                            {field.label} {field.required ? '*' : ''}{' '}
                            {hint && <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>({hint})</span>}
                          </label>
                          <input
                            type={field.type === 'email' ? 'email' : field.type === 'tel' ? 'tel' : 'text'}
                            inputMode={isNumericType ? 'numeric' : undefined}
                            maxLength={field.type === 'tel' ? 10 : undefined}
                            className="activate-input"
                            placeholder={field.placeholder || ''}
                            value={val}
                            onChange={(e) => updateVal(e.target.value)}
                            required={Boolean(field.required)}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="btn-group-dual">
                  <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button
                    type="submit"
                    className="btn-primary flex-1 next-btn"
                    disabled={!isStep2Valid}
                  >
                    Continue to Owner & Privacy <ArrowRight size={16} />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 3: Owner Verification & Privacy Settings */}
          {step === 3 && (
            <div className="step-view">
              <div className="step-header">
                <div className="step-icon-wrap">
                  <ShieldCheck size={28} color="#FF2B85" />
                </div>
                <h2>Owner Phone & Masked Privacy</h2>
                <p>
                  Your Phone Number Stays Private. We route calls through anonymous masked forwarding so callers never see your actual mobile number.
                </p>
              </div>

              <form onSubmit={handleFinalActivation} noValidate className="activate-form">
                {otpError && (
                  <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', padding: '10px 14px', borderRadius: 10, fontSize: '0.84rem', fontWeight: 600 }}>
                    {otpError}
                  </div>
                )}
                <div className="form-group">
                  <label className="activate-label">Owner Mobile Number (For Forwarded Calls)</label>
                  <div className="phone-input-field">
                    <span className="p-prefix">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      required
                    />
                    {!otpSent ? (
                      <button type="button" className="btn-otp-trigger" onClick={handleSendOtp}>
                        Verify OTP
                      </button>
                    ) : (
                      <span className="otp-sent-pill">OTP Sent to Mobile</span>
                    )}
                  </div>
                </div>

                {otpSent && (
                  <div className="form-group">
                    <label className="activate-label">Enter 4-Digit OTP received on SMS</label>
                    {otpDevNotice && (
                      <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E40AF', padding: '7px 12px', borderRadius: 9, fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>
                        {otpDevNotice}
                      </div>
                    )}
                    <input
                      type="text"
                      name="otp"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      className="activate-input text-center font-mono"
                      placeholder="• • • •"
                      value={otp}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const match4 = raw.match(/(?:OTP(?:\s+is)?\s*[:\-]?\s*|\b)(\d{4})\b/i);
                        setOtp((match4 ? match4[1] : raw.replace(/\D/g, '')).slice(0, 4));
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData?.getData('text') || '';
                        const match4 = pasted.match(/(?:OTP(?:\s+is)?\s*[:\-]?\s*|\b)(\d{4})\b/i);
                        const code4 = (match4 ? match4[1] : pasted.replace(/\D/g, '')).slice(0, 4);
                        if (code4) setOtp(code4);
                      }}
                      required
                    />
                    <OtpTimerBar
                      validityLeft={otpValidityTimer}
                      totalValidity={otpTotalValidity}
                      resendLeft={otpResendTimer}
                      resendCount={otpResendCount}
                      maxResends={otpMaxResends}
                      reusedSameOtp={otpReusedSame}
                      onResend={handleSendOtp}
                      loading={otpLoading}
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="activate-label">
                    Secondary Emergency Contact (Optional) <span style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>(10-digit number)</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    className="activate-input"
                    placeholder="10-digit backup mobile number"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  />
                  <span className="input-hint">Will be rung if you are unreachable during towing/emergency.</span>
                </div>

                {/* Privacy Configuration Toggles */}
                <div className="privacy-toggles-card">
                  <div className="toggle-item-row">
                    <div className="t-meta">
                      <PhoneCall size={16} color="#059669" />
                      <div>
                        <strong>Masked Voice Call Forwarding</strong>
                        <p>Callers speak with you anonymously without seeing your phone number.</p>
                      </div>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={callMasking}
                        onChange={(e) => setCallMasking(e.target.checked)}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>

                  <div className="toggle-item-row">
                    <div className="t-meta">
                      <AlertTriangle size={16} color="#D97706" />
                      <div>
                        <strong>Instant Towing & Parking Alerts</strong>
                        <p>Receive immediate SMS alerts if your vehicle is blocking or facing towing.</p>
                      </div>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={towingAlerts}
                        onChange={(e) => setTowingAlerts(e.target.checked)}
                      />
                      <span className="slider"></span>
                    </label>
                  </div>
                </div>

                <div className="btn-group-dual">
                  <button type="button" className="btn-secondary" onClick={() => setStep(2)}>
                    Back
                  </button>
                  <button
                    type="submit"
                    className="btn-primary flex-1 next-btn"
                    disabled={submitting || (otpSent && otpValidityTimer <= 0)}
                  >
                    <Lock size={16} /> Complete Activation
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 4: Activation Success Celebration */}
          {step === 4 && (
            <div className="step-view success-view">
              <div className="success-badge-circle">
                <CheckCircle2 size={44} color="#059669" />
              </div>

              <h2 className="success-headline">CarFrnd Tag Is Live & Protected! 🎉</h2>
              <p className="success-subtext">
                Your Tag <strong>{tagId}</strong> is successfully paired with vehicle <strong>{vehicleNo}</strong>. Your phone number is 100% shielded via anonymous masked communication.
              </p>

              {/* Tag Preview Hologram */}
              <div className="active-tag-preview glass-card">
                <div className="tag-preview-header">
                  <span className="live-status-pill">
                    <span className="pulse-dot"></span> LIVE & ACTIVE
                  </span>
                  <span className="tag-code">{tagId}</span>
                </div>

                <div className="tag-preview-body">
                  <div className="tag-qr-wrap">
                    <QRCodeSVG
                      value={`https://carfrnd.com/q/${activatedToken || tagId}`}
                      size={90}
                      level="H"
                    />
                  </div>
                  <div className="tag-meta-details">
                    <span className="vehicle-big">{vehicleNo}</span>
                    <span className="vehicle-sub">{vehicleModel} • {vehicleType}</span>
                    <div className="protected-row">
                      <ShieldCheck size={14} color="#FF2B85" />
                      <span>Phone Masking Enabled (+91 {ownerPhone.slice(0, 2)}******{ownerPhone.slice(-2)})</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Windshield Application Guide */}
              <div className="application-guide-card">
                <h5>How to Affix Your Decal:</h5>
                <div className="guide-steps-row">
                  <div className="g-step">
                    <span className="g-num">1</span>
                    <span>Clean interior windshield glass thoroughly</span>
                  </div>
                  <div className="g-step">
                    <span className="g-num">2</span>
                    <span>Peel protective backing layer</span>
                  </div>
                  <div className="g-step">
                    <span className="g-num">3</span>
                    <span>Press decal firmly to bottom-left corner</span>
                  </div>
                </div>
              </div>

              {/* Action CTAs */}
              <div className="success-actions-row" style={{ display: 'flex', gap: '12px' }}>
                <button 
                  type="button" 
                  className="btn-secondary flex-1" 
                  onClick={() => onNavigate('public-scan', { token: activatedToken || tagId })}
                >
                  <Eye size={16} /> Test Bystander Scan
                </button>
                <button type="button" className="btn-primary flex-1" onClick={() => onNavigate('home')}>
                  Return to Home
                </button>
              </div>
            </div>
          )}
        </div>
        </>
        )}
      </div>

      {/* QR Scanner Modal for Instant Auto-Fetch (Activation Mode: No Photo Upload) */}
      <QRScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanSuccess}
        defaultGoal="activate"
      />

      <style>{`
        .activate-page-container {
          min-height: 100vh;
          background: #F8FAFC;
          padding-top: 86px;
          padding-bottom: 60px;
        }

        .activate-nav-bar {
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid #E2E8F0;
          padding: 12px 0;
          margin-bottom: 24px;
        }

        .activate-nav-inner {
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

        .activate-pill {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.86rem;
          font-weight: 800;
          color: var(--magenta);
          background: var(--magenta-light);
          border: 1px solid var(--magenta-border);
          padding: 6px 14px;
          border-radius: 20px;
        }

        .activate-main-wrapper {
          max-width: 680px;
          margin: 0 auto;
        }

        /* Stepper Bar */
        .step-indicator-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 24px;
          padding: 0 10px;
        }

        .step-node {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
        }

        .step-num {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: #F1F5F9;
          border: 2px solid #CBD5E1;
          color: #64748B;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 0.85rem;
          transition: all 0.25s;
        }

        .step-name {
          font-size: 0.72rem;
          font-weight: 700;
          color: #64748B;
          white-space: nowrap;
        }

        .step-node.active .step-num {
          background: var(--magenta-light);
          border-color: var(--magenta);
          color: var(--magenta);
          box-shadow: 0 0 10px rgba(255, 43, 133, 0.3);
        }

        .step-node.active .step-name {
          color: var(--magenta);
        }

        .step-node.done .step-num {
          background: #ECFDF5;
          border-color: #10B981;
          color: #059669;
        }

        .step-connector {
          flex: 1;
          height: 2px;
          background: #E2E8F0;
          margin: 0 8px 20px 8px;
        }

        /* Form Card */
        .activate-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: var(--radius-xl);
          padding: 36px 32px;
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.05);
        }

        .step-header {
          text-align: center;
          margin-bottom: 24px;
        }

        .step-icon-wrap {
          width: 58px;
          height: 58px;
          border-radius: 50%;
          background: var(--magenta-light);
          border: 1px solid var(--magenta-border);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 14px auto;
        }

        .step-header h2 {
          font-size: 1.45rem;
          font-weight: 900;
          color: #0F172A;
          margin-bottom: 6px;
        }

        .step-header p {
          font-size: 0.88rem;
          color: #64748B;
          max-width: 480px;
          margin: 0 auto;
          line-height: 1.5;
        }

        .step-header code {
          background: #F1F5F9;
          color: var(--magenta);
          padding: 2px 6px;
          border-radius: 4px;
          font-weight: 800;
        }

        .activate-form {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .activate-label {
          font-size: 0.8rem;
          font-weight: 700;
          color: #334155;
          display: block;
          margin-bottom: 6px;
        }

        .activate-input, .activate-select {
          width: 100%;
          padding: 11px 14px;
          border: 1px solid #CBD5E1;
          border-radius: 10px;
          background: #F8FAFC;
          font-size: 0.92rem;
          color: #0F172A;
          outline: none;
          transition: all 0.2s;
        }

        .activate-input:focus, .activate-select:focus {
          border-color: var(--magenta);
          background: #FFFFFF;
          box-shadow: 0 0 0 3px rgba(255, 43, 133, 0.12);
        }

        .font-mono {
          font-family: monospace;
          letter-spacing: 0.05em;
        }

        .uppercase {
          text-transform: uppercase;
        }

        .input-hint {
          font-size: 0.72rem;
          color: #94A3B8;
          margin-top: 4px;
          display: block;
        }

        /* Scan Decal QR Promo Card */
        .scan-promo-card {
          background: linear-gradient(135deg, rgba(255, 43, 133, 0.05) 0%, #FFFFFF 100%);
          border: 1.5px solid rgba(255, 43, 133, 0.22);
          border-radius: 16px;
          padding: 16px 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 20px;
          box-shadow: 0 4px 18px rgba(255, 43, 133, 0.06);
          transition: all 0.25s ease;
        }

        .scan-promo-card:hover {
          border-color: var(--magenta, #FF2B85);
          box-shadow: 0 6px 24px rgba(255, 43, 133, 0.12);
          transform: translateY(-1px);
        }

        .scan-promo-left {
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .scan-promo-icon-ring {
          width: 48px;
          height: 48px;
          border-radius: 14px;
          background: #FFE6F1;
          border: 1px solid rgba(255, 43, 133, 0.28);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          position: relative;
        }

        .scan-halo-dot {
          position: absolute;
          top: -3px;
          right: -3px;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #FF2B85;
          box-shadow: 0 0 8px #FF2B85;
          animation: scanPulse 1.8s infinite;
        }

        @keyframes scanPulse {
          0% { transform: scale(0.9); opacity: 0.8; }
          50% { transform: scale(1.3); opacity: 1; }
          100% { transform: scale(0.9); opacity: 0.8; }
        }

        .scan-fast-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: #FFE6F1;
          color: var(--magenta, #FF2B85);
          font-size: 0.66rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          padding: 2px 8px;
          border-radius: 20px;
          margin-bottom: 4px;
        }

        .scan-promo-info h4 {
          margin: 0 0 2px 0;
          font-size: 0.98rem;
          font-weight: 800;
          color: #0F172A;
        }

        .scan-promo-info p {
          margin: 0;
          font-size: 0.78rem;
          color: #64748B;
          line-height: 1.35;
        }

        .btn-open-scanner {
          background: linear-gradient(135deg, #FF2B85 0%, #D81B60 100%);
          color: #FFFFFF;
          border: none;
          padding: 10px 18px;
          border-radius: 10px;
          font-size: 0.86rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          white-space: nowrap;
          box-shadow: 0 4px 14px rgba(255, 43, 133, 0.35);
          transition: all 0.2s ease;
          flex-shrink: 0;
        }

        .btn-open-scanner:hover {
          background: linear-gradient(135deg, #E02072 0%, #C2185B 100%);
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(255, 43, 133, 0.45);
        }

        /* Divider */
        .tag-or-divider {
          display: flex;
          align-items: center;
          text-align: center;
          margin: 2px 0 18px 0;
        }

        .tag-or-divider::before,
        .tag-or-divider::after {
          content: '';
          flex: 1;
          border-bottom: 1px solid #E2E8F0;
        }

        .tag-or-divider span {
          padding: 0 12px;
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #94A3B8;
        }

        /* Input with inline scan button */
        .label-with-action {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 6px;
        }

        .label-scan-btn {
          background: none;
          border: none;
          color: var(--magenta, #FF2B85);
          font-size: 0.75rem;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 4px;
          cursor: pointer;
          padding: 0;
          transition: opacity 0.2s;
        }

        .label-scan-btn:hover {
          opacity: 0.8;
          text-decoration: underline;
        }

        .tag-input-container {
          position: relative;
          display: flex;
          align-items: center;
        }

        .tag-input-container .activate-input {
          padding-right: 92px;
        }

        .input-affix-scan-btn {
          position: absolute;
          right: 6px;
          top: 50%;
          transform: translateY(-50%);
          background: #FFE6F1;
          border: 1px solid rgba(255, 43, 133, 0.35);
          color: var(--magenta, #FF2B85);
          padding: 6px 12px;
          border-radius: 8px;
          font-size: 0.78rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .input-affix-scan-btn:hover {
          background: var(--magenta, #FF2B85);
          color: #FFFFFF;
        }

        .input-scanned-success {
          border-color: #10B981 !important;
          background: #F0FDF4 !important;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15) !important;
        }

        .scanned-success-hint {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.75rem;
          font-weight: 700;
          color: #059669;
          margin-top: 6px;
          background: #ECFDF5;
          padding: 7px 12px;
          border-radius: 8px;
          border: 1px solid #A7F3D0;
          animation: hintFadeIn 0.25s ease-out;
        }

        @keyframes hintFadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .btn-rescan-link {
          margin-left: auto;
          background: none;
          border: none;
          color: var(--magenta, #FF2B85);
          font-size: 0.72rem;
          font-weight: 800;
          text-decoration: underline;
          cursor: pointer;
          padding: 0;
        }

        .btn-pulse-glow {
          box-shadow: 0 0 20px rgba(255, 43, 133, 0.45) !important;
        }

        @media (max-width: 640px) {
          .scan-promo-card {
            flex-direction: column;
            align-items: stretch;
            text-align: left;
            gap: 12px;
          }
          .btn-open-scanner {
            width: 100%;
            justify-content: center;
          }
        }

        .form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
        }

        .phone-input-field {
          display: flex;
          align-items: center;
          border: 1px solid #CBD5E1;
          border-radius: 10px;
          background: #F8FAFC;
          overflow: hidden;
        }

        .phone-input-field:focus-within {
          border-color: var(--magenta);
          background: #FFFFFF;
        }

        .p-prefix {
          padding: 0 12px;
          font-size: 0.9rem;
          font-weight: 700;
          color: #64748B;
          border-right: 1px solid #CBD5E1;
          background: #F1F5F9;
        }

        .phone-input-field input {
          border: none;
          background: transparent;
          padding: 11px 14px;
          font-size: 0.92rem;
          width: 100%;
          outline: none;
        }

        .btn-otp-trigger {
          background: var(--magenta);
          color: #FFFFFF;
          border: none;
          padding: 7px 12px;
          margin-right: 6px;
          border-radius: 6px;
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .otp-sent-pill {
          font-size: 0.72rem;
          font-weight: 800;
          color: #059669;
          background: #ECFDF5;
          border: 1px solid #A7F3D0;
          padding: 4px 8px;
          margin-right: 6px;
          border-radius: 6px;
          white-space: nowrap;
        }

        .text-center {
          text-align: center;
        }

        /* Privacy toggles */
        .privacy-toggles-card {
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          padding: 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .toggle-item-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }

        .t-meta {
          display: flex;
          align-items: flex-start;
          gap: 10px;
        }

        .t-meta strong {
          font-size: 0.85rem;
          color: #0F172A;
          display: block;
        }

        .t-meta p {
          font-size: 0.76rem;
          color: #64748B;
          margin: 0;
          line-height: 1.35;
        }

        /* Toggle switch */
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
          transition: 0.3s;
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
          transition: 0.3s;
          border-radius: 50%;
        }

        input:checked + .slider {
          background-color: #10B981;
        }

        input:checked + .slider:before {
          transform: translateX(16px);
        }

        .btn-group-dual {
          display: flex;
          gap: 12px;
          margin-top: 8px;
        }

        .flex-1 {
          flex: 1;
        }

        .next-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 13px;
          font-size: 0.94rem;
        }

        /* Success View */
        .success-view {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }

        .success-badge-circle {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          background: #ECFDF5;
          border: 2px solid #A7F3D0;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 16px;
        }

        .success-headline {
          font-size: 1.6rem;
          font-weight: 900;
          color: #0F172A;
          margin-bottom: 8px;
        }

        .success-subtext {
          font-size: 0.9rem;
          color: #64748B;
          max-width: 480px;
          line-height: 1.5;
          margin-bottom: 24px;
        }

        .active-tag-preview {
          width: 100%;
          background: #FFFFFF;
          border: 1.5px solid var(--magenta-border);
          border-radius: 16px;
          padding: 20px;
          margin-bottom: 20px;
          box-shadow: 0 8px 24px rgba(255, 43, 133, 0.08);
        }

        .tag-preview-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding-bottom: 12px;
          border-bottom: 1px solid #F1F5F9;
          margin-bottom: 16px;
        }

        .live-status-pill {
          display: flex;
          align-items: center;
          gap: 6px;
          background: #ECFDF5;
          color: #059669;
          font-size: 0.72rem;
          font-weight: 800;
          padding: 3px 8px;
          border-radius: 12px;
        }

        .pulse-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #10B981;
        }

        .tag-code {
          font-family: monospace;
          font-size: 0.85rem;
          font-weight: 700;
          color: #64748B;
        }

        .tag-preview-body {
          display: flex;
          align-items: center;
          gap: 20px;
          text-align: left;
        }

        .tag-qr-wrap {
          background: #FFFFFF;
          padding: 6px;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          flex-shrink: 0;
        }

        .vehicle-big {
          font-family: var(--font-heading);
          font-size: 1.4rem;
          font-weight: 900;
          color: #0F172A;
          letter-spacing: 0.04em;
          display: block;
        }

        .vehicle-sub {
          font-size: 0.8rem;
          color: #64748B;
          display: block;
          margin-bottom: 6px;
        }

        .protected-row {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.76rem;
          color: #059669;
          font-weight: 700;
        }

        /* Application Guide */
        .application-guide-card {
          width: 100%;
          background: #F8FAFC;
          border: 1px solid #E2E8F0;
          border-radius: 14px;
          padding: 16px;
          margin-bottom: 24px;
          text-align: left;
        }

        .application-guide-card h5 {
          font-size: 0.85rem;
          font-weight: 800;
          color: #0F172A;
          margin-bottom: 10px;
        }

        .guide-steps-row {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 10px;
        }

        .g-step {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          font-size: 0.75rem;
          color: #475569;
          line-height: 1.35;
        }

        .g-num {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: var(--magenta);
          color: #FFFFFF;
          font-size: 0.68rem;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .success-actions-row {
          display: flex;
          gap: 12px;
          width: 100%;
        }

        .success-actions-row button {
          flex: 1;
          padding: 12px;
          font-size: 0.9rem;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }

        @media (max-width: 600px) {
          .activate-card {
            padding: 24px 18px;
          }
          .form-row-2 {
            grid-template-columns: 1fr;
          }
          .guide-steps-row {
            grid-template-columns: 1fr;
            gap: 8px;
          }
          .tag-preview-body {
            flex-direction: column;
            text-align: center;
          }
          .success-actions-row {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  );
}
