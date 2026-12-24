import React, { useState, useEffect } from 'react';
import { QrCode, Smartphone, Sparkles, Menu, X, User, LogOut, Truck } from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { usePricing } from '../context/PricingContext';

export default function Navbar({ onOpenOrderTag, onOpenAccount, onOpenScanner, onNavigate, currentView }) {
  const { customerPrice = 490 } = usePricing();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { customer, isLoggedIn, openSignInModal, openSignOutModal } = useCustomerAuth();

  useEffect(() => {
    if (!isLoggedIn) setMobileMenuOpen(false);
  }, [isLoggedIn]);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLinkClick = (e, view, hash) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (onNavigate) {
      onNavigate(view);
    }
    if (hash && view === 'home') {
      setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    }
  };

  const getCustomerInitial = () => {
    if (!customer?.name) return 'C';
    return customer.name.trim().charAt(0).toUpperCase();
  };

  const getCustomerFirstName = () => {
    if (!customer?.name) return customer?.phone ? customer.phone.slice(-4) : 'Member';
    return customer.name.split(' ')[0];
  };

  return (
    <header className={`navbar-header ${scrolled ? 'scrolled' : ''}`}>
      <div className="container nav-container">
        {/* Crisp Logo with TM */}
        <a href="/" className="brand-logo" onClick={(e) => handleLinkClick(e, 'home')}>
          <img src="/carfrndlogo.png" alt="CarFrnd Logo" className="brand-logo-img" />
          <span className="brand-tm-symbol" aria-hidden="true">TM</span>
        </a>

        {/* Desktop Nav Links */}
        <nav className="desktop-nav">
          <a
            href="#app-showcase"
            className={`nav-link ${currentView === 'home' ? 'active' : ''}`}
            onClick={(e) => handleLinkClick(e, 'home', 'app-showcase')}
          >
            <Smartphone className="nav-icon" size={16} />
            How It Works
          </a>
          {/* Track Order & Activate Tag only visible after customer signs in */}
          {isLoggedIn && (
            <>
              <a
                href="/track-order"
                className={`nav-link ${currentView === 'track-order' ? 'active-nav' : ''}`}
                onClick={(e) => handleLinkClick(e, 'track-order')}
              >
                <Truck className="nav-icon" size={16} />
                Track Order
              </a>
              <a
                href="/activate-tag"
                className={`nav-link ${currentView === 'activate-tag' ? 'active-nav' : ''}`}
                onClick={(e) => handleLinkClick(e, 'activate-tag')}
              >
                <Sparkles className="nav-icon" size={16} />
                Activate Tag
              </a>
            </>
          )}
        </nav>

        {/* Action CTAs */}
        <div className="nav-actions">
          {/* Universal QR Scanner Button: Works for Reach Owner (Complaint) & Tag Activation */}
          <button 
            className="btn-scan-header" 
            onClick={onOpenScanner}
            title="Scan CarFrnd Tag to Reach Owner or Activate"
            aria-label="Scan CarFrnd Tag"
          >
            <div className="btn-scan-icon-wrap">
              <QrCode size={15} />
              <span className="scan-ping-dot"></span>
            </div>
            <span className="btn-scan-label">Scan Tag</span>
          </button>

          <button className="btn-primary btn-nav-cta" onClick={onOpenOrderTag}>
            <Sparkles size={15} />
            <span>Get Tag ₹{customerPrice}</span>
          </button>

          {/* Dynamic Sign In / Account Buttons */}
          {isLoggedIn ? (
            <div className="logged-in-nav-group">
              <button className="btn-account-pill" onClick={onOpenAccount} title="My Account & Vehicle Tags">
                <div className="nav-avatar-circle">
                  {getCustomerInitial()}
                </div>
                <span className="nav-customer-name">Hi, {getCustomerFirstName()}</span>
              </button>

              <button 
                className="btn-signout-header" 
                onClick={openSignOutModal}
                title="Sign Out"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button 
              className="btn-signin-nav" 
              onClick={openSignInModal} 
              title="Sign In to CarFrnd"
            >
              <div className="btn-signin-icon-wrap">
                <User size={15} />
              </div>
              <span className="btn-signin-label">Sign In</span>
            </button>
          )}

          {/* Mobile Hamburger Toggle — shown only when signed in */}
          {isLoggedIn && (
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X size={24} color="#0F172A" /> : <Menu size={24} color="#0F172A" />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Drawer (Signed-In Navigation & Account Hub) */}
      {isLoggedIn && mobileMenuOpen && (
        <div className="mobile-drawer">
          <button
            type="button"
            className="mobile-drawer-scan-banner"
            onClick={() => {
              setMobileMenuOpen(false);
              if (onOpenAccount) onOpenAccount();
            }}
          >
            <div className="mobile-scan-icon-bubble" style={{ fontWeight: 800, color: '#FFFFFF', background: 'linear-gradient(135deg, #FF2B85 0%, #7928CA 100%)', border: 'none' }}>
              {getCustomerInitial()}
            </div>
            <div className="mobile-scan-banner-info">
              <span className="mobile-scan-title">{customer?.name || 'CarFrnd Member'}</span>
              <span className="mobile-scan-sub">{customer?.phone} • My Account &amp; Orders</span>
            </div>
            <span className="mobile-scan-badge">ACCOUNT</span>
          </button>

          <a href="/" onClick={(e) => handleLinkClick(e, 'home')}>Home</a>
          <a href="#app-showcase" onClick={(e) => handleLinkClick(e, 'home', 'app-showcase')}>How CarFrnd Tag Works</a>
          <a href="/track-order" onClick={(e) => handleLinkClick(e, 'track-order')}>Track Order</a>
          <a href="/activate-tag" onClick={(e) => handleLinkClick(e, 'activate-tag')}>Activate Tag</a>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              openSignOutModal();
            }}
            style={{ color: '#E11D48', fontWeight: 800, borderBottom: 'none' }}
          >
            Sign Out
          </a>

          <div className="mobile-drawer-actions">
            <button className="btn-primary full-w" onClick={() => { setMobileMenuOpen(false); onOpenOrderTag(); }}>
              Buy CarFrnd Tag — ₹{customerPrice}
            </button>
          </div>
        </div>
      )}

      <style>{`
        .navbar-header {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          z-index: 100;
          height: 68px;
          display: flex;
          align-items: center;
          transition: all 0.3s ease;
          background: rgba(255, 255, 255, 0.98);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border-bottom: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
        }

        .navbar-header.scrolled {
          height: 62px;
          background: rgba(255, 255, 255, 0.99);
          border-bottom: 1px solid rgba(255, 43, 133, 0.2);
          box-shadow: 0 4px 15px rgba(15, 23, 42, 0.06);
        }

        .nav-container {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 94%;
          max-width: 1360px;
          margin: 0 auto;
        }

        .brand-logo {
          display: flex;
          align-items: center;
          text-decoration: none;
          height: 48px;
          min-width: auto;
          margin-right: 12px;
          position: relative;
          z-index: 2;
          flex-shrink: 0;
        }

        .brand-logo-img {
          height: 34px;
          width: auto;
          max-width: 195px;
          object-fit: contain;
          display: block;
          transition: transform 0.2s ease;
        }

        .brand-logo-img:hover {
          transform: scale(1.03);
        }

        .brand-tm-symbol {
          font-size: 0.56rem;
          font-weight: 800;
          color: #FF2B85;
          letter-spacing: 0.02em;
          align-self: flex-start;
          margin-top: 7px;
          margin-left: 2px;
          line-height: 1;
          user-select: none;
        }

        .desktop-nav {
          display: flex;
          align-items: center;
          gap: 22px;
        }

        .nav-link {
          color: #334155;
          text-decoration: none;
          font-size: 0.9rem;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
          transition: all 0.2s ease;
        }

        @media (max-width: 1140px) and (min-width: 901px) {
          .desktop-nav {
            gap: 14px;
          }
          .nav-link {
            font-size: 0.84rem;
          }
        }

        .nav-link:hover, .nav-link.active-nav {
          color: var(--magenta);
        }

        .nav-icon {
          color: var(--magenta);
        }

        .nav-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }

        .btn-nav-cta {
          padding: 9px 18px;
          font-size: 0.86rem;
          border-radius: 10px;
          white-space: nowrap;
          flex-shrink: 0;
        }

        /* High-End Universal Scan Header Button */
        .btn-scan-header {
          background: #0F172A;
          color: #FFFFFF;
          border: 1.5px solid rgba(255, 43, 133, 0.45);
          padding: 7px 15px 7px 10px;
          border-radius: 12px;
          font-weight: 700;
          font-size: 0.86rem;
          line-height: 1;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          box-shadow: 0 2px 10px rgba(15, 23, 42, 0.12), 0 0 14px rgba(255, 43, 133, 0.15);
          position: relative;
          overflow: hidden;
        }

        .btn-scan-header:hover {
          background: #1E293B;
          border-color: #FF2B85;
          color: #FFFFFF;
          box-shadow: 0 4px 18px rgba(255, 43, 133, 0.35);
          transform: translateY(-1px);
        }

        .btn-scan-icon-wrap {
          width: 24px;
          height: 24px;
          border-radius: 6px;
          background: rgba(255, 43, 133, 0.22);
          color: #FF2B85;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
        }

        .scan-ping-dot {
          position: absolute;
          top: -2px;
          right: -2px;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #10B981;
          box-shadow: 0 0 6px #10B981;
          animation: scanPing 1.8s infinite;
        }

        @keyframes scanPing {
          0% { transform: scale(0.9); opacity: 1; }
          70% { transform: scale(1.6); opacity: 0; }
          100% { transform: scale(0.9); opacity: 0; }
        }

        /* High-End Sign In Button */
        .btn-signin-nav {
          background: #FFF8FB;
          color: #0F172A;
          border: 1.5px solid rgba(255, 43, 133, 0.35);
          padding: 7px 16px 7px 10px;
          border-radius: 12px;
          font-weight: 700;
          font-size: 0.88rem;
          line-height: 1;
          white-space: nowrap;
          flex-shrink: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          box-shadow: 0 2px 8px rgba(255, 43, 133, 0.08);
        }

        .btn-signin-icon-wrap {
          width: 24px;
          height: 24px;
          border-radius: 7px;
          background: rgba(255, 43, 133, 0.14);
          color: #FF2B85;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
        }

        .btn-signin-nav:hover {
          border-color: #FF2B85;
          color: #FF2B85;
          background: #FFF0F6;
          box-shadow: 0 4px 14px rgba(255, 43, 133, 0.2);
          transform: translateY(-1px);
        }

        .btn-signin-nav:hover .btn-signin-icon-wrap {
          background: #FF2B85;
          color: #FFFFFF;
        }

        /* Logged In User Pill Group */
        .logged-in-nav-group {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .btn-account-pill {
          background: #F8FAFC;
          color: #0F172A;
          border: 1px solid #CBD5E1;
          padding: 5px 12px 5px 6px;
          border-radius: 20px;
          font-weight: 700;
          font-size: 0.85rem;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: all 0.2s ease;
        }

        .btn-account-pill:hover {
          border-color: #FF2B85;
          background: #FFF0F6;
        }

        .nav-avatar-circle {
          width: 26px;
          height: 26px;
          border-radius: 50%;
          background: linear-gradient(135deg, #FF2B85 0%, #7928CA 100%);
          color: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.75rem;
          font-weight: 800;
        }

        .nav-customer-name {
          color: #0F172A;
          font-weight: 700;
        }

        /* Clean Sign Out Header Button */
        .btn-signout-header {
          background: #FFF1F2;
          color: #E11D48;
          border: 1px solid #FECDD3;
          padding: 7px 12px;
          border-radius: 10px;
          font-weight: 700;
          font-size: 0.82rem;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 5px;
          transition: all 0.2s ease;
        }

        .btn-signout-header:hover {
          background: #E11D48;
          color: #FFFFFF;
          border-color: #E11D48;
          box-shadow: 0 2px 10px rgba(225, 29, 72, 0.25);
        }

        .mobile-menu-btn {
          display: none;
          background: none;
          border: none;
          cursor: pointer;
          padding: 4px;
        }

        .mobile-drawer {
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: #FFFFFF;
          border-bottom: 1px solid var(--border-light);
          padding: 20px 24px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          box-shadow: 0 15px 35px rgba(0,0,0,0.1);
        }

        .mobile-drawer-scan-banner {
          display: flex;
          align-items: center;
          gap: 12px;
          background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%);
          border: 1.5px solid rgba(255, 43, 133, 0.4);
          padding: 12px 14px;
          border-radius: 14px;
          color: #FFFFFF;
          text-align: left;
          cursor: pointer;
          margin-bottom: 6px;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.12);
          transition: all 0.2s ease;
          width: 100%;
        }

        .mobile-drawer-scan-banner:active {
          transform: scale(0.98);
        }

        .mobile-scan-icon-bubble {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: rgba(255, 43, 133, 0.18);
          border: 1px solid rgba(255, 43, 133, 0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .mobile-scan-banner-info {
          display: flex;
          flex-direction: column;
          flex: 1;
        }

        .mobile-scan-title {
          font-size: 0.92rem;
          font-weight: 800;
          color: #FFFFFF;
        }

        .mobile-scan-sub {
          font-size: 0.72rem;
          color: #94A3B8;
          font-weight: 600;
        }

        .mobile-scan-badge {
          background: #FF2B85;
          color: #FFFFFF;
          font-size: 0.65rem;
          font-weight: 900;
          padding: 3px 7px;
          border-radius: 6px;
          letter-spacing: 0.04em;
        }

        .mobile-drawer a {
          color: #0F172A;
          text-decoration: none;
          font-weight: 700;
          font-size: 1rem;
          padding: 8px 0;
          border-bottom: 1px solid #F1F5F9;
        }

        .mobile-drawer-actions {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-top: 10px;
        }

        .full-w {
          width: 100%;
        }

        @media (max-width: 900px) {
          .navbar-header {
            height: 60px;
          }
          .navbar-header.scrolled {
            height: 56px;
          }
          .nav-container {
            width: 100%;
            padding: 0 14px;
            gap: 8px;
          }
          .desktop-nav {
            display: none;
          }
          .mobile-menu-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 34px;
            padding: 2px;
            flex-shrink: 0;
          }
          .btn-nav-cta {
            display: none;
          }
          .btn-scan-header {
            height: 34px;
            padding: 0 11px 0 7px;
            font-size: 0.78rem;
            gap: 6px;
            border-radius: 10px;
          }
          .btn-scan-header .btn-scan-icon-wrap {
            width: 20px;
            height: 20px;
          }
          .btn-signin-nav {
            height: 34px;
            padding: 0 11px 0 7px;
            font-size: 0.78rem;
            gap: 6px;
            border-radius: 10px;
          }
          .btn-signin-nav .btn-signin-icon-wrap {
            width: 20px;
            height: 20px;
          }
          .btn-account-pill {
            height: 34px;
            padding: 0 10px 0 5px;
            font-size: 0.78rem;
            gap: 6px;
            max-width: 128px;
            white-space: nowrap;
            overflow: hidden;
          }
          .nav-customer-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .logged-in-nav-group {
            display: none;
          }
          .brand-logo {
            height: 36px;
            min-width: 0;
            flex-shrink: 1;
            margin-right: 4px;
            margin-left: 0;
          }
          .brand-logo-img {
            height: 24px;
            max-width: 128px;
          }
          .nav-actions {
            gap: 6px;
          }
        }

        @media (max-width: 440px) {
          .nav-container {
            padding: 0 12px;
            gap: 6px;
          }
          .brand-logo-img {
            height: 21px;
            max-width: 106px;
          }
          .brand-tm-symbol {
            font-size: 0.46rem;
            margin-top: 5px;
            margin-left: 1px;
          }
          .btn-scan-header {
            height: 32px;
            padding: 0 9px 0 6px;
            font-size: 0.74rem;
            gap: 5px;
            border-radius: 9px;
          }
          .btn-signin-nav {
            height: 32px;
            padding: 0 9px 0 6px;
            font-size: 0.74rem;
            gap: 5px;
            border-radius: 9px;
          }
          .btn-scan-header .btn-scan-icon-wrap,
          .btn-signin-nav .btn-signin-icon-wrap {
            width: 19px;
            height: 19px;
          }
          .btn-signin-nav .btn-signin-label,
          .btn-scan-header .btn-scan-label {
            font-size: 0.74rem;
          }
          .btn-account-pill {
            height: 32px;
            padding: 0 8px 0 4px;
            font-size: 0.74rem;
            max-width: 114px;
          }
          .mobile-menu-btn {
            width: 28px;
            height: 32px;
            padding: 2px;
          }
        }
      `}</style>
    </header>
  );
}
