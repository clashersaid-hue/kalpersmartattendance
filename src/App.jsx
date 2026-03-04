import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import QRScanner from './components/QRScanner';
import AdminPanel from './components/AdminPanel';
import './App.css';

// Import Logo
import logoImage from './assets/kalperapplogo.png';

function App() {
  // --- STATE MANAGEMENT ---
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [inputPin, setInputPin] = useState('');

  // State untuk pop up "About Aplikasi"
  const [showAboutModal, setShowAboutModal] = useState(false);

  // Absensi
  const [aktivitas, setAktivitas] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pesan, setPesan] = useState(null);

  // Manual Input
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualNisn, setManualNisn] = useState('');
  const [manualKeterangan, setManualKeterangan] = useState('Sakit');

  // Search Siswa
  const [studentList, setStudentList] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);

  const PIN_RAHASIA = '1234';

  const daftarAktivitas = [
    {
      id: 'Masuk',
      label: 'Masuk',
      icon: '🏫',
      warna: 'linear-gradient(135deg, #10B981, #047857)',
    },
    {
      id: 'Pulang',
      label: 'Pulang',
      icon: '🏠',
      warna: 'linear-gradient(135deg, #F43F5E, #BE123C)',
    },
    {
      id: 'Kunjungan Perpus',
      label: 'Perpus',
      icon: '📚',
      warna: 'linear-gradient(135deg, #3B82F6, #1D4ED8)',
    },
    {
      id: 'Eskul',
      label: 'Eskul',
      icon: '⚽',
      warna: 'linear-gradient(135deg, #F97316, #C2410C)',
    },
  ];

  // --- EFFECT ---
  useEffect(() => {
    const fetchSiswa = async () => {
      const { data } = await supabase.from('siswa').select('nisn, nama');
      if (data) setStudentList(data);
    };
    fetchSiswa();
  }, []);

  // --- LOGIC ---
  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchText(value);
    if (manualNisn && value !== searchText) setManualNisn('');
    if (value.length > 0) {
      const matches = studentList.filter(
        (s) =>
          s.nama.toLowerCase().includes(value.toLowerCase()) ||
          s.nisn.includes(value)
      );
      setSuggestions(matches.slice(0, 5));
    } else {
      setSuggestions([]);
    }
  };

  const selectStudent = (siswa) => {
    setManualNisn(siswa.nisn);
    setSearchText(`${siswa.nama} (${siswa.nisn})`);
    setSuggestions([]);
  };

  const handleAdminClick = () => {
    setShowPinModal(true);
    setInputPin('');
  };

  const checkPin = (e) => {
    e.preventDefault();
    if (inputPin === PIN_RAHASIA) {
      setShowPinModal(false);
      setIsAdminMode(true);
    } else {
      alert('PIN Salah!');
      setInputPin('');
    }
  };

  const handleScan = async (nisn) => {
    if (loading || pesan) return;
    kirimDataAbsensi(nisn, aktivitas);
  };

  const handleBatal = () => {
    setAktivitas(null);
    setLoading(false);
    setPesan(null);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualNisn) return alert('Silakan pilih siswa!');
    kirimDataAbsensi(manualNisn, manualKeterangan);
    setSearchText('');
    setManualNisn('');
    setShowManualModal(false);
  };

  const kirimDataAbsensi = async (nisn, status) => {
    setLoading(true);
    setPesan(null);
    try {
      const { data, error } = await supabase.rpc('catat_absensi', {
        nisn_siswa: nisn,
        nama_aktivitas: status,
      });
      if (error) throw error;
      setPesan({ sukses: data.success, text: data.message });
    } catch (err) {
      setPesan({ sukses: false, text: err.message });
    } finally {
      setLoading(false);
      setTimeout(() => {
        setPesan(null);
      }, 2500);
    }
  };

  // --- RENDER ADMIN ---
  if (isAdminMode) {
    return <AdminPanel onBack={() => setIsAdminMode(false)} />;
  }

  // --- RENDER USER UI ---
  return (
    <div className="kalper-layout">
      {/* Header Wave Decoration */}
      <div className="kalper-header-wave"></div>

      {/* Dashboard Button (Diperbarui dengan Icon Rumah & Animasi) */}
      <button
        className="kalper-dashboard-trigger"
        onClick={() => (window.location.href = '/dashboard')}
        aria-label="Kembali ke Dashboard"
      >
        🏠
      </button>

      {/* Admin Button */}
      <button
        className="kalper-admin-trigger"
        onClick={handleAdminClick}
        aria-label="Admin Panel"
      >
        ⚙️
      </button>

      <div className="kalper-container">
        {/* LOGO (Diperbarui agar bisa diklik dan memunculkan modal About) */}
        <div
          className="kalper-logo-wrapper clickable-logo"
          onClick={() => setShowAboutModal(true)}
          title="Klik untuk info aplikasi"
        >
          <img src={logoImage} alt="Logo" className="kalper-logo" />
        </div>
        <h1 className="kalper-title">KalperApp</h1>

        {/* CARD UTAMA */}
        <div className="kalper-card-wrapper">
          {/* MENU GRID */}
          {!aktivitas && (
            <>
              <div className="kalper-grid-menu">
                {daftarAktivitas.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setAktivitas(item.id)}
                    className="kalper-btn-menu"
                    style={{ background: item.warna }}
                  >
                    <span className="kalper-icon">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  setManualNisn('');
                  setSearchText('');
                  setShowManualModal(true);
                }}
                className="kalper-btn-manual"
              >
                <span style={{ fontSize: '1.2rem' }}>📝</span>
                <span>Input Manual (Sakit/Izin)</span>
              </button>
            </>
          )}

          {/* SCANNER VIEW */}
          {aktivitas && (
            <div className="kalper-scanner-section">
              <button className="kalper-btn-back" onClick={handleBatal}>
                ⬅️ Kembali ke Menu
              </button>

              <h3
                style={{
                  textAlign: 'center',
                  margin: '0 0 15px 0',
                  color: '#334155',
                }}
              >
                Absen: <span style={{ color: '#ff6d00' }}>{aktivitas}</span>
              </h3>

              <div style={{ position: 'relative', width: '100%' }}>
                {/* ALERT OVERLAY */}
                {pesan && (
                  <div className="kalper-scan-alert-overlay">
                    <span
                      className={`alert-icon ${
                        pesan.sukses ? 'text-success' : 'text-error'
                      }`}
                    >
                      {pesan.sukses ? '✅' : '⚠️'}
                    </span>
                    <span className="alert-title">
                      {pesan.sukses ? 'Berhasil' : 'Gagal'}
                    </span>
                    <span className="alert-desc">{pesan.text}</span>
                  </div>
                )}

                {/* SCANNER BOX */}
                <div className="kalper-scanner-box">
                  <QRScanner onScanSuccess={handleScan} />
                </div>
              </div>

              <p
                style={{
                  textAlign: 'center',
                  color: '#64748b',
                  fontSize: '0.85rem',
                  marginTop: '15px',
                }}
              >
                {loading
                  ? 'Sedang memproses data...'
                  : 'Arahkan kamera ke kode QR siswa'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* --- MODAL ABOUT APLIKASI (Tambahan Baru) --- */}
      {showAboutModal && (
        <div
          className="kalper-modal-overlay"
          onClick={() => setShowAboutModal(false)}
        >
          <div
            className="kalper-about-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="kalper-modal-header">ℹ️ Tentang Aplikasi</div>

            <div className="kalper-about-content">
              <p>
                <strong>KalperApp (Smart Attendance)</strong> adalah sistem
                presensi pintar berbasis QR Code yang dirancang khusus untuk{' '}
                <strong>SDN Kalijaga Permai</strong>.
              </p>
              <p>
                Aplikasi ini dikembangkan dan didesain oleh{' '}
                <strong>Akhmad Said</strong> sebagai bentuk dedikasi dan
                kontribusi nyata di dunia pendidikan demi menciptakan ekosistem
                sekolah yang lebih modern.
              </p>
              <p>
                Tujuan utama sistem ini adalah menumbuhkan kedisiplinan serta
                ketertiban siswa. Di sisi lain, aplikasi ini sangat memudahkan
                dewan guru dalam mengontrol kehadiran siswa secara akurat,
                praktis, serta dapat mengunduh laporan rekapitulasi absensi
                secara <em>real-time</em>.
              </p>
            </div>

            <button
              className="btn-submit"
              style={{ width: '100%' }}
              onClick={() => setShowAboutModal(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* --- MODAL PIN --- */}
      {showPinModal && (
        <div className="kalper-modal-overlay">
          <div className="kalper-modal">
            <div className="kalper-modal-header">🔒 Akses Admin</div>
            <form
              onSubmit={checkPin}
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div className="kalper-pin-wrapper">
                <input
                  type="password"
                  className="kalper-pin-input"
                  maxLength="4"
                  placeholder="••••"
                  value={inputPin}
                  onChange={(e) => setInputPin(e.target.value)}
                  autoFocus
                  inputMode="numeric"
                  autoComplete="off"
                />
              </div>
              <div className="kalper-modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => setShowPinModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn-submit">
                  Masuk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL MANUAL --- */}
      {showManualModal && (
        <div className="kalper-modal-overlay">
          <div className="kalper-modal">
            <div className="kalper-modal-header">📝 Input Manual</div>
            <form onSubmit={handleManualSubmit} style={{ width: '100%' }}>
              <label
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 'bold',
                  display: 'block',
                  marginBottom: '8px',
                }}
              >
                Cari Siswa:
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="kalper-input"
                  placeholder="Ketik Nama..."
                  value={searchText}
                  onChange={handleSearchChange}
                />
                {suggestions.length > 0 && (
                  <ul
                    style={{
                      position: 'absolute',
                      top: '55px',
                      left: 0,
                      right: 0,
                      background: 'white',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      listStyle: 'none',
                      padding: 0,
                      margin: 0,
                      zIndex: 20,
                      boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                      maxHeight: '160px',
                      overflowY: 'auto',
                    }}
                  >
                    {suggestions.map((s) => (
                      <li
                        key={s.nisn}
                        onClick={() => selectStudent(s)}
                        style={{
                          padding: '12px 16px',
                          borderBottom: '1px solid #f1f5f9',
                          cursor: 'pointer',
                          fontSize: '0.9rem',
                        }}
                      >
                        <strong style={{ display: 'block', color: '#1e293b' }}>
                          {s.nama}
                        </strong>
                        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          NISN: {s.nisn}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <label
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 'bold',
                  display: 'block',
                  marginBottom: '8px',
                }}
              >
                Keterangan:
              </label>
              <select
                className="kalper-input"
                value={manualKeterangan}
                onChange={(e) => setManualKeterangan(e.target.value)}
              >
                <option value="Sakit">🤒 Sakit</option>
                <option value="Izin">✉️ Izin</option>
                <option value="Alpha">❌ Alpha</option>
              </select>

              <div
                className="kalper-modal-actions"
                style={{ marginTop: '10px' }}
              >
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => setShowManualModal(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={!manualNisn}
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="kalper-footer-section">
        <p style={{ margin: 0, fontWeight: '700', fontSize: '1rem' }}>
          Sistem Absensi SDN Kalijaga Permai
        </p>
        <p style={{ margin: '6px 0 0 0', opacity: 0.7, fontSize: '0.8rem' }}>
          Developed by Akhmad Said © 2026
        </p>
      </footer>
    </div>
  );
}

export default App;
