import React from 'react';
import { Clock, RotateCcw, ShieldCheck, AlertCircle } from 'lucide-react';

function formatCountdown(totalSec) {
  const s = Math.max(0, Number(totalSec || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function OtpTimerBar({
  validityLeft = 0,
  totalValidity = 300,
  resendLeft = 0,
  resendCount = 0,
  maxResends = 3,
  reusedSameOtp = false,
  onResend,
  loading = false,
}) {
  const safeTotal = Math.max(1, Number(totalValidity || 300));
  const pct = Math.max(0, Math.min(100, Math.round((validityLeft / safeTotal) * 100)));
  const isExpired = validityLeft <= 0;
  const isExpiringSoon = !isExpired && validityLeft <= 45;
  const maxResendsReached = !isExpired && resendCount >= maxResends;

  const toneBg = isExpired ? '#FEF2F2' : isExpiringSoon ? '#FFFBEB' : '#F0FDF4';
  const toneBorder = isExpired ? '#FECACA' : isExpiringSoon ? '#FDE68A' : '#BBF7D0';
  const toneText = isExpired ? '#B91C1C' : isExpiringSoon ? '#B45309' : '#047857';
  const barColor = isExpired ? '#EF4444' : isExpiringSoon ? '#F59E0B' : '#10B981';

  return (
    <div
      style={{
        width: '100%',
        marginTop: 12,
        padding: '12px 14px',
        borderRadius: 12,
        background: '#F8FAFC',
        border: '1px solid #E2E8F0',
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
        textAlign: 'left',
      }}
    >
      {/* Validity Status & Live Timer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 10px',
            borderRadius: 999,
            background: toneBg,
            border: `1px solid ${toneBorder}`,
            color: toneText,
            fontSize: '0.76rem',
            fontWeight: 700,
          }}
        >
          {isExpired ? <AlertCircle size={13} /> : <ShieldCheck size={13} />}
          {isExpired ? (
            <span>OTP Expired — Request a new code</span>
          ) : (
            <span>
              {isExpiringSoon ? 'Expiring soon: ' : 'OTP valid for '}
              <strong>{formatCountdown(validityLeft)}</strong>
            </span>
          )}
        </div>

        {/* 30s Resend Cooldown or Active Button */}
        {maxResendsReached ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '0.74rem',
              fontWeight: 700,
              color: '#B45309',
              background: '#FFFBEB',
              border: '1px solid #FDE68A',
              padding: '4px 10px',
              borderRadius: 999,
            }}
          >
            <Clock size={12} />
            <span>New code in {formatCountdown(validityLeft)}</span>
          </div>
        ) : resendLeft > 0 ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '0.76rem',
              fontWeight: 700,
              color: '#64748B',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              padding: '4px 10px',
              borderRadius: 999,
            }}
          >
            <Clock size={12} color="#FF2B85" />
            <span>
              Resend in <strong>{resendLeft}s</strong>
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onResend}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '0.78rem',
              fontWeight: 800,
              color: isExpired ? '#FFFFFF' : '#FF2B85',
              background: isExpired ? '#FF2B85' : '#FFF0F6',
              border: '1px solid #FFD6E8',
              padding: '5px 12px',
              borderRadius: 999,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1,
              transition: 'all 0.15s ease',
            }}
          >
            <RotateCcw size={12} />
            <span>{loading ? 'Sending...' : isExpired ? 'Request New OTP' : 'Resend Same OTP'}</span>
          </button>
        )}
      </div>

      {/* Slim Validity Progress Bar */}
      <div
        style={{
          width: '100%',
          height: 4,
          borderRadius: 999,
          background: '#E2E8F0',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: barColor,
            transition: 'width 0.9s linear, background-color 0.3s ease',
          }}
        />
      </div>

      <div style={{ fontSize: '0.72rem', color: '#64748B', lineHeight: 1.45 }}>
        {reusedSameOtp
          ? `Same OTP re-sent (${resendCount}/${maxResends} resends used). This OTP is valid for 5 minutes.`
          : `This OTP is valid for 5 minutes. If you don't receive the SMS, you can request another OTP after the countdown ends. You can request up to ${maxResends} resends.`}
      </div>
    </div>
  );
}
