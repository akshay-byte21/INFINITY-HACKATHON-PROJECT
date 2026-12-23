import React, { useState } from 'react';
import axios from 'axios';
import {
  ShieldCheck,
  Lock,
  User,
  MapPin,
  Building2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Cpu,
  Radio,
  Map as MapIcon,
  ArrowRight,
  AlertCircle
} from 'lucide-react';
import { AP_DISTRICTS } from '../data/apDistricts';

const AdminLogin = ({ onLogin, API_URL }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showCredGuide, setShowCredGuide] = useState(false);
  const [selectedQuickDistrict, setSelectedQuickDistrict] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await axios.post(`${API_URL}/admin/login`, {
        username: username.trim(),
        password: password.trim()
      });

      const { token, admin } = res.data;
      onLogin(token, admin);
    } catch (err) {
      console.error('Login error:', err);
      setError(err.response?.data?.error || 'Invalid credentials. Please verify and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDistrictSelect = (districtCode) => {
    setSelectedQuickDistrict(districtCode);
    if (!districtCode) return;

    if (districtCode === 'super_admin') {
      setUsername('admin');
      setPassword('admin123');
    } else {
      setUsername(`admin_${districtCode}`);
      setPassword(`${districtCode}@123`);
    }
    setError('');
  };

  return (
    <div className="login-shell">
      {/* Left Executive Hero Panel */}
      <div className="login-hero">
        <div className="login-hero-grid" />

        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.65rem', marginBottom: '2.5rem' }}>
            <div className="sidebar-logo-mark" style={{ width: '44px', height: '44px' }}>
              <Building2 size={22} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.01em' }}>
                AP Civic Command
              </div>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                Government of Andhra Pradesh
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.35rem 0.85rem',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#34d399',
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              marginBottom: '1.25rem'
            }}
          >
            <span className="live-dot" /> 26 Districts Unified Portal
          </div>

          <h1 style={{ fontSize: '2.45rem', fontWeight: 800, lineHeight: 1.14, letterSpacing: '-0.03em', marginBottom: '1rem', maxWidth: '520px' }}>
            Intelligent Urban Grievance & Field Operations.
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: '1rem', lineHeight: 1.65, maxWidth: '480px', marginBottom: '2.25rem' }}>
            Coordinate municipal departments, verify AI-triaged citizen reports, and dispatch field agents across all 26 Andhra Pradesh districts in real time.
          </p>

          <div style={{ display: 'grid', gap: '0.9rem', maxWidth: '470px' }}>
            {[
              {
                icon: <Cpu size={18} color="#34d399" />,
                title: 'AI Vision Triage & Routing',
                desc: 'Automated department classification and duplicate awareness.'
              },
              {
                icon: <MapIcon size={18} color="#34d399" />,
                title: 'Official 26-District Geo-Intelligence',
                desc: 'Exact GPS pinning bounded cleanly to AP district perimeters.'
              },
              {
                icon: <Radio size={18} color="#34d399" />,
                title: 'Real-Time Dual App Push Sync',
                desc: 'Instant alerts across Citizen Reporter and Field Agent apps.'
              }
            ].map((item) => (
              <div
                key={item.title}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.85rem',
                  padding: '0.9rem 1rem',
                  borderRadius: '14px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(148, 163, 184, 0.14)'
                }}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.14)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  {item.icon}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.15rem' }}>{item.title}</div>
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 1, fontSize: '0.78rem', color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2rem' }}>
          <span>Municipal Administration & Urban Development</span>
          <span>Encrypted Role-Based Access</span>
        </div>
      </div>

      {/* Right Authentication Form Pane */}
      <div className="login-form-pane">
        <div className="login-card animate-slide-up">
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.6rem' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#059669'
                }}
              >
                <ShieldCheck size={22} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                  Officer Sign In
                </h2>
                <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0 }}>
                  Access your state or district command console
                </p>
              </div>
            </div>
          </div>

          {/* Quick Select District */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '0.85rem 0.95rem',
              marginBottom: '1.25rem'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.76rem',
                fontWeight: 700,
                color: '#334155',
                marginBottom: '0.45rem',
                textTransform: 'uppercase',
                letterSpacing: '0.03em'
              }}
            >
              <MapPin size={14} color="#059669" /> Quick Jurisdiction Autofill
            </label>
            <select
              className="select-modern"
              value={selectedQuickDistrict}
              onChange={(e) => handleQuickDistrictSelect(e.target.value)}
              style={{ width: '100%', cursor: 'pointer' }}
            >
              <option value="">-- Choose State or District Account --</option>
              <option value="super_admin">State Super-Admin (All 26 Districts)</option>
              <optgroup label="26 Andhra Pradesh Districts">
                {AP_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.code}>
                    {d.name} District ({d.hq})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {error && (
            <div
              style={{
                padding: '0.75rem 0.9rem',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '10px',
                fontSize: '0.83rem',
                marginBottom: '1.15rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontWeight: 600
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}>
                Officer Username
              </label>
              <div style={{ position: 'relative' }}>
                <User size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  required
                  className="input-modern"
                  placeholder="e.g. admin_visakhapatnam or admin"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  style={{ width: '100%', paddingLeft: '2.45rem', paddingTop: '0.68rem', paddingBottom: '0.68rem' }}
                />
              </div>
            </div>

            <div style={{ marginBottom: '1.35rem' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}>
                Security Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="input-modern"
                  placeholder="Enter district credentials"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', paddingLeft: '2.45rem', paddingRight: '2.5rem', paddingTop: '0.68rem', paddingBottom: '0.68rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', padding: '0.78rem 1rem', fontSize: '0.92rem' }}
            >
              <span>{loading ? 'Authenticating...' : 'Enter Command Dashboard'}</span>
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          {/* Collapsible Credentials Reference */}
          <div style={{ marginTop: '1.35rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
            <button
              type="button"
              onClick={() => setShowCredGuide((v) => !v)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'none',
                border: 'none',
                padding: '0.2rem 0',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#475569',
                cursor: 'pointer'
              }}
            >
              <span>Credential Format Reference</span>
              {showCredGuide ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showCredGuide && (
              <div style={{ marginTop: '0.65rem', padding: '0.75rem', borderRadius: '10px', background: '#f8fafc', fontSize: '0.76rem', color: '#475569', lineHeight: 1.6 }}>
                <div>
                  <strong>Super Admin:</strong> <code>admin</code> / <code>admin123</code>
                </div>
                <div>
                  <strong>District Officer:</strong> <code>admin_&lt;code&gt;</code> / <code>&lt;code&gt;@123</code>
                </div>
                <div style={{ color: '#64748b', marginTop: '0.2rem' }}>
                  Example: <code>admin_visakhapatnam</code> / <code>visakhapatnam@123</code>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
