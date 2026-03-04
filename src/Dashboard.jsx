import React, { useState, useEffect, useMemo } from 'react';
import App from './App';
import { supabase } from './supabaseClient';
import './Dashboard.css';
import logo from './assets/kalperapplogo.png';

const Dashboard = () => {
  // --- STATE TAMPILAN & KONTROL ---
  const [view, setView] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');

  // --- STATE PENYIMPANAN DATA MENTAH (Di-fetch 1x Saja) ---
  const [rawAllData, setRawAllData] = useState([]);
  const [siswaDataList, setSiswaDataList] = useState([]);
  const [classList, setClassList] = useState([]);
  const [dataFetched, setDataFetched] = useState(false);

  // --- STATE FILTER & MODAL ---
  const [lateThreshold, setLateThreshold] = useState('07:00'); // Diubah ke mode string flesibel
  const [earlyBirdClass, setEarlyBirdClass] = useState('Semua');

  const [reportClassSelected, setReportClassSelected] = useState('Semua');
  const [reportMonthSelected, setReportMonthSelected] = useState(
    new Date().getMonth().toString()
  );
  const [reportLateThreshold, setReportLateThreshold] = useState('07:00'); // Diubah ke mode string flesibel

  const [searchSiswaModal, setSearchSiswaModal] = useState('');
  const [filterKelasModal, setFilterKelasModal] = useState('Semua');
  const [selectedBar, setSelectedBar] = useState(null);

  // Portal Orang Tua
  const [searchQuery, setSearchQuery] = useState('');
  const [studentData, setStudentData] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [studentStats, setStudentStats] = useState(null); // Tambahan state grafik total
  const [loadingSearch, setLoadingSearch] = useState(false);

  // Utilitas Tanggal & Waktu
  const currentMonthName = useMemo(
    () => new Date().toLocaleDateString('id-ID', { month: 'long' }),
    []
  );
  const today = useMemo(() => new Date(), []);

  const listBulan = [
    { val: '0', label: 'Januari' },
    { val: '1', label: 'Februari' },
    { val: '2', label: 'Maret' },
    { val: '3', label: 'April' },
    { val: '4', label: 'Mei' },
    { val: '5', label: 'Juni' },
    { val: '6', label: 'Juli' },
    { val: '7', label: 'Agustus' },
    { val: '8', label: 'September' },
    { val: '9', label: 'Oktober' },
    { val: '10', label: 'November' },
    { val: '11', label: 'Desember' },
  ];

  // --- LOGIC HELPERS ---
  const formatShortDate = (d) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(
      d.getMonth() + 1
    ).padStart(2, '0')}`;
  const formatFullDate = (d) =>
    d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const cekKeterlambatan = (jamStr, batas) => {
    if (!jamStr || jamStr === '-') return false;
    try {
      // Lebih toleran karena input sekarang string bebas
      const [jam, menit] = jamStr.split(':').map(Number);
      const [batasJam, batasMenit] = batas.split(':').map(Number);

      if (isNaN(jam) || isNaN(batasJam)) return false;

      return jam > batasJam || (jam === batasJam && menit > batasMenit);
    } catch (e) {
      return false;
    }
  };

  // --- MENGAMBIL DATA MENTAH DARI DATABASE (HANYA 1 KALI) ---
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        // 1. Fetch Data Siswa & Rombel
        const { data: siswaRaw } = await supabase
          .from('siswa')
          .select('id, nisn, nama');
        const { data: rombelRaw } = await supabase
          .from('rombel_siswa')
          .select('siswa_id, nama_rombel');

        let allSiswa = [];
        let uniqueClasses = new Set();
        if (siswaRaw) {
          allSiswa = siswaRaw.map((s) => {
            const rList = rombelRaw?.filter((x) => x.siswa_id === s.id) || [];
            const rombelArr = rList.map((r) => r.nama_rombel);
            rombelArr.forEach((r) => uniqueClasses.add(r));
            return {
              ...s,
              rombelArr: rombelArr,
              kelas: rombelArr.length > 0 ? rombelArr.join(', ') : '-',
            };
          });
          setSiswaDataList(allSiswa);
          setClassList(
            Array.from(uniqueClasses).sort((a, b) =>
              a.localeCompare(b, undefined, { numeric: true })
            )
          );
        }

        // 2. Fetch ALL Data Absensi
        const { data: allAbsen } = await supabase
          .from('view_rekap_absen')
          .select('*')
          .order('jam', { ascending: true });
        if (allAbsen) {
          setRawAllData(allAbsen);
        }
      } catch (err) {
        console.error('Error fetching data:', err);
      } finally {
        setDataFetched(true);
        setTimeout(() => setIsLoading(false), 800);
      }
    };

    if (!dataFetched) {
      fetchInitialData();
    }
  }, [dataFetched]);

  // =========================================================================
  // --- KALKULASI DATA REAL-TIME (useMemo) - MENCEGAH BUG & INFINITE LOOP ---
  // =========================================================================

  // 1. Kalkulasi Tanggal & Statistik Mingguan
  const { weekDates, weeklyStats, maxValLine } = useMemo(() => {
    const day = today.getDay();
    const diffToMonday = today.getDate() - day + (day === 0 ? -6 : 1);
    const startOfWeek = new Date(today);
    startOfWeek.setDate(diffToMonday);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 5);

    const datesArr = [];
    const daysLabel = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    for (let i = 0; i < 6; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      datesArr.push({
        day: daysLabel[i],
        shortDate: formatShortDate(d),
        fullDate: formatFullDate(d),
      });
    }

    const startWeekStr = startOfWeek.toISOString().split('T')[0];
    const endWeekStr = endOfWeek.toISOString().split('T')[0];

    const stats = [0, 0, 0, 0, 0, 0];
    rawAllData.forEach((item) => {
      if (
        item.tanggal >= startWeekStr &&
        item.tanggal <= endWeekStr &&
        (item.jenis_aktivitas || '').toLowerCase() === 'masuk'
      ) {
        const dayIndex = new Date(item.tanggal).getDay();
        if (dayIndex >= 1 && dayIndex <= 6) stats[dayIndex - 1]++;
      }
    });

    const maxLine = Math.max(...stats) === 0 ? 10 : Math.max(...stats);
    return { weekDates: datesArr, weeklyStats: stats, maxValLine: maxLine };
  }, [rawAllData, today]);

  // 2. Kalkulasi Pie Chart Dashboard
  const { pieStats, topEarlyBirds } = useMemo(() => {
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    let tepat = 0,
      terlambat = 0;
    const uniqueStudents = [];
    const seenNisn = new Set();

    rawAllData.forEach((item) => {
      const d = new Date(item.tanggal);
      if (
        d.getMonth() === currentMonth &&
        d.getFullYear() === currentYear &&
        (item.jenis_aktivitas || '').toLowerCase() === 'masuk'
      ) {
        cekKeterlambatan(item.jam, lateThreshold) ? terlambat++ : tepat++;

        const siswaInfo = siswaDataList.find((s) => s.nisn === item.nisn);
        const sRombelArr = siswaInfo?.rombelArr || [];

        if (earlyBirdClass === 'Semua' || sRombelArr.includes(earlyBirdClass)) {
          if (!seenNisn.has(item.nisn)) {
            uniqueStudents.push({
              ...item,
              nama: siswaInfo?.nama || 'Unknown',
              kelas: sRombelArr.join(', ') || '-',
            });
            seenNisn.add(item.nisn);
          }
        }
      }
    });

    const total = tepat + terlambat;
    const pctTepat = total === 0 ? 0 : Math.round((tepat / total) * 100);

    return {
      pieStats: { tepat, terlambat, persenTepat: pctTepat },
      topEarlyBirds: uniqueStudents.slice(0, 5),
    };
  }, [rawAllData, today, lateThreshold, earlyBirdClass, siswaDataList]);

  // 3. Helper untuk Laporan Semester
  const getSemesterStats = (tipe) => {
    const filtered = rawAllData.filter((log) => {
      const m = new Date(log.tanggal).getMonth();
      const isGanjil = m >= 6 && m <= 11;
      const isGenap = m >= 0 && m <= 5;
      if (tipe === 'ganjil' && !isGanjil) return false;
      if (tipe === 'genap' && !isGenap) return false;

      if (reportClassSelected !== 'Semua') {
        const sInfo = siswaDataList.find((s) => s.nisn === log.nisn);
        return (
          sInfo &&
          sInfo.rombelArr &&
          sInfo.rombelArr.includes(reportClassSelected)
        );
      }
      return true;
    });

    let tepat = 0,
      telat = 0;
    filtered.forEach((log) => {
      if ((log.jenis_aktivitas || '').toLowerCase() === 'masuk') {
        cekKeterlambatan(log.jam, reportLateThreshold) ? telat++ : tepat++;
      }
    });

    const total = tepat + telat;
    const pctTepat = total === 0 ? 0 : Math.round((tepat / total) * 100);
    return { pctTepat, hasData: total > 0 };
  };

  const statGanjil = useMemo(
    () => getSemesterStats('ganjil'),
    [rawAllData, reportClassSelected, reportLateThreshold, siswaDataList]
  );
  const statGenap = useMemo(
    () => getSemesterStats('genap'),
    [rawAllData, reportClassSelected, reportLateThreshold, siswaDataList]
  );

  // --- FUNGSI PORTAL ORANG TUA ---
  const handleParentSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setLoadingSearch(true);
    setStudentData(null);
    setHistoryData([]);
    setStudentStats(null); // Reset Stats

    try {
      let query = supabase.from('siswa').select('*').limit(1);
      /^\d+$/.test(searchQuery)
        ? (query = query.eq('nisn', searchQuery))
        : (query = query.ilike('nama', `%${searchQuery}%`));
      const { data: siswa, error: errSiswa } = await query.single();

      if (errSiswa || !siswa) {
        alert('Data siswa tidak ditemukan.');
      } else {
        const { data: rombelList } = await supabase
          .from('rombel_siswa')
          .select('nama_rombel')
          .eq('siswa_id', siswa.id);
        siswa.kelas =
          rombelList && rombelList.length > 0
            ? rombelList.map((r) => r.nama_rombel).join(', ')
            : '-';
        setStudentData(siswa);

        // Fetch History 20 Terakhir
        const { data: rekap } = await supabase
          .from('view_rekap_absen')
          .select('*')
          .eq('nisn', siswa.nisn)
          .order('tanggal', { ascending: false })
          .limit(20);
        if (rekap) setHistoryData(rekap);

        // Fetch Total Keseluruhan untuk Grafik
        const { data: allAbsenSiswa } = await supabase
          .from('view_rekap_absen')
          .select('jenis_aktivitas')
          .eq('nisn', siswa.nisn);

        let sHadir = 0,
          sSakit = 0,
          sIzin = 0,
          sAlpha = 0;
        if (allAbsenSiswa) {
          allAbsenSiswa.forEach((log) => {
            const act = (log.jenis_aktivitas || '').toLowerCase();
            if (act === 'masuk') sHadir++;
            else if (act === 'sakit') sSakit++;
            else if (act === 'izin') sIzin++;
            else if (act === 'alpha') sAlpha++;
          });
        }
        setStudentStats({
          hadir: sHadir,
          sakit: sSakit,
          izin: sIzin,
          alpha: sAlpha,
        });
      }
    } catch (err) {
      console.error('Error Search:', err);
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleAppAccess = (e) => {
    e.preventDefault();
    if (passwordInput === 'k4lp3rjuara1') {
      setIsAuthorized(true);
      setView('app');
      setPasswordInput('');
    } else alert('Password Salah!');
  };

  // --- RENDER HELPERS: GRAFIK SVG ---
  const renderSVGLineChart = () => {
    const startOfWeekStr = weekDates[0]?.fullDate || '';
    const filteredWeek = rawAllData.filter((log) => {
      if (reportClassSelected !== 'Semua') {
        const sInfo = siswaDataList.find((s) => s.nisn === log.nisn);
        if (
          !sInfo ||
          !sInfo.rombelArr ||
          !sInfo.rombelArr.includes(reportClassSelected)
        )
          return false;
      }
      return true;
    });

    const dataHadir = [0, 0, 0, 0, 0, 0];
    const dataSakit = [0, 0, 0, 0, 0, 0];
    const dataIzin = [0, 0, 0, 0, 0, 0];
    const dataAlpha = [0, 0, 0, 0, 0, 0];

    filteredWeek.forEach((log) => {
      const dayIndex = new Date(log.tanggal).getDay() - 1;
      if (dayIndex >= 0 && dayIndex <= 5) {
        const act = (log.jenis_aktivitas || '').toLowerCase();
        if (act === 'masuk') dataHadir[dayIndex]++;
        else if (act === 'sakit') dataSakit[dayIndex]++;
        else if (act === 'izin') dataIzin[dayIndex]++;
        else if (act === 'alpha') dataAlpha[dayIndex]++;
      }
    });

    const maxValChart = Math.max(
      ...dataHadir,
      ...dataSakit,
      ...dataIzin,
      ...dataAlpha,
      10
    );
    const getPoints = (dataArr, height = 190) =>
      dataArr
        .map(
          (val, idx) =>
            `${(idx / 5) * 100}%,${height - (val / maxValChart) * 160}`
        )
        .join(' ');

    return (
      <svg width="100%" height="100%" style={{ overflow: 'visible' }}>
        {[0, 25, 50, 75, 100].map((y) => (
          <line
            key={y}
            x1="0"
            y1={`${y}%`}
            x2="100%"
            y2={`${y}%`}
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="1"
          />
        ))}
        <polyline
          points={getPoints(dataHadir)}
          fill="none"
          stroke="#10b981"
          strokeWidth="3"
        />
        <polyline
          points={getPoints(dataSakit)}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2"
          strokeDasharray="4"
        />
        <polyline
          points={getPoints(dataIzin)}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2"
          strokeDasharray="4"
        />
        <polyline
          points={getPoints(dataAlpha)}
          fill="none"
          stroke="#ef4444"
          strokeWidth="2"
        />
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
          <text
            key={i}
            x={`${(i / 5) * 100}%`}
            y="230"
            fill="#94a3b8"
            fontSize="12"
            textAnchor="middle"
          >
            {d}
          </text>
        ))}
      </svg>
    );
  };

  const renderSVGMontlyBar = () => {
    const filteredMonth = rawAllData.filter((log) => {
      if (new Date(log.tanggal).getMonth().toString() !== reportMonthSelected)
        return false;
      if (reportClassSelected !== 'Semua') {
        const sInfo = siswaDataList.find((s) => s.nisn === log.nisn);
        return (
          sInfo &&
          sInfo.rombelArr &&
          sInfo.rombelArr.includes(reportClassSelected)
        );
      }
      return true;
    });

    let h = 0,
      s = 0,
      i = 0,
      a = 0;
    filteredMonth.forEach((log) => {
      const act = (log.jenis_aktivitas || '').toLowerCase();
      if (act === 'masuk') h++;
      else if (act === 'sakit') s++;
      else if (act === 'izin') i++;
      else if (act === 'alpha') a++;
    });

    const values = [h, s, i, a];
    const colors = ['#10b981', '#f59e0b', '#3b82f6', '#ef4444'];
    const maxValBar = Math.max(...values, 10);

    return (
      <div
        style={{
          display: 'flex',
          height: '180px',
          alignItems: 'flex-end',
          justifyContent: 'space-around',
          marginTop: '20px',
        }}
      >
        {['Hadir', 'Sakit', 'Izin', 'Alpha'].map((cat, idx) => {
          const heightPct = (values[idx] / maxValBar) * 100;
          return (
            <div
              key={idx}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '20%',
              }}
            >
              <span
                style={{
                  fontSize: '0.85rem',
                  color: 'white',
                  marginBottom: '8px',
                  fontWeight: 'bold',
                }}
              >
                {values[idx]}
              </span>
              <div
                style={{
                  width: '100%',
                  backgroundColor: colors[idx],
                  height: `${Math.max(5, heightPct)}%`,
                  borderRadius: '6px 6px 0 0',
                  boxShadow: `0 0 10px ${colors[idx]}40`,
                  transition: 'height 0.5s ease',
                }}
              ></div>
              <span
                style={{
                  fontSize: '0.8rem',
                  color: '#94a3b8',
                  marginTop: '10px',
                }}
              >
                {cat}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // --- DAFTAR SISWA (Mencegah Modal Hilang) ---
  const filteredSiswaList = useMemo(() => {
    return siswaDataList.filter((s) => {
      const matchSearch =
        s.nama.toLowerCase().includes(searchSiswaModal.toLowerCase()) ||
        s.nisn.includes(searchSiswaModal);
      const matchClass =
        filterKelasModal === 'Semua' ||
        (s.rombelArr && s.rombelArr.includes(filterKelasModal));
      return matchSearch && matchClass;
    });
  }, [siswaDataList, searchSiswaModal, filterKelasModal]);

  return (
    <div className="dashboard-wrapper">
      {isLoading ? (
        <div className="loading-container">
          <div className="loading-content" style={{ textAlign: 'center' }}>
            <div className="logo-wrapper-anim">
              <img src={logo} alt="Loading..." className="loading-logo" />
            </div>
            <h2
              style={{
                color: '#f8f9fa',
                letterSpacing: '2px',
                margin: '0 0 15px 0',
              }}
            >
              KALPER SMART ATTENDANCE
            </h2>
            <div className="custom-loader"></div>
          </div>
        </div>
      ) : view === 'app' && isAuthorized ? (
        <div
          style={{
            background: '#F8F9FA',
            minHeight: '100vh',
            position: 'relative',
          }}
        >
          <App />
        </div>
      ) : (
        <div className="dashboard-container">
          {/* HEADER */}
          <header className="dash-header anim-entry">
            <div className="brand-wrapper">
              <img src={logo} alt="Logo" className="dash-logo" />
              <div className="dash-title">
                <h1>Dashboard Absensi</h1>
                <p>SDN KALIJAGA PERMAI</p>
              </div>
            </div>
            <div className="date-badge">
              📅{' '}
              {new Date().toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </div>
          </header>

          {/* WELCOME BANNER */}
          {view === 'dashboard' && (
            <div
              className="welcome-banner anim-entry"
              style={{ animationDelay: '0.15s' }}
            >
              <h2 className="welcome-title">
                Selamat Datang di Portal Presensi Cerdas 👋
              </h2>
              <p className="welcome-text">
                Fasilitas ini dikembangkan secara khusus untuk SDN Kalijaga
                Permai. Anda dapat memantau kedisiplinan dan rekapitulasi
                kehadiran siswa secara real-time berdasarkan sinkronisasi server
                terpusat.
              </p>
              <div className="welcome-actions">
                <button
                  className="btn-primary anim-click"
                  onClick={() => setView('login')}
                >
                  📷 Mode Scanner
                </button>
                <button
                  className="btn-outline anim-click"
                  onClick={() => setView('parent')}
                >
                  👨‍👩‍👧‍👦 Portal Orang Tua
                </button>
              </div>
            </div>
          )}

          {/* MAIN DASHBOARD */}
          {view === 'dashboard' && (
            <>
              <div className="stats-grid">
                {/* TOTAL SISWA CARD - Dialihkan ke mode page (student_list) */}
                <div
                  className="stat-card total-student-card anim-entry"
                  onClick={(e) => {
                    e.stopPropagation();
                    setView('student_list');
                  }}
                >
                  <div className="stat-title">
                    <span>🎓 Total Siswa</span>
                    <span
                      style={{
                        fontSize: '0.8rem',
                        background: 'rgba(255,255,255,0.2)',
                        padding: '6px 12px',
                        borderRadius: '20px',
                      }}
                    >
                      Lihat Daftar ➔
                    </span>
                  </div>
                  <div>
                    <span className="total-number">{siswaDataList.length}</span>
                    <span className="total-label">
                      Siswa Terdaftar (Pastikan Data Lengkap)
                    </span>
                  </div>
                </div>

                {/* GRAFIK MINGGUAN */}
                <div className="stat-card wide-card anim-entry">
                  <div className="stat-title">
                    <span>📈 Kehadiran Sekolah Minggu Ini</span>
                  </div>
                  <div className="chart-container">
                    {weekDates.map((item, idx) => {
                      const count = weeklyStats[idx];
                      const h = maxValLine > 0 ? (count / maxValLine) * 100 : 0;
                      return (
                        <div
                          key={idx}
                          className="bar-wrapper anim-click"
                          onClick={() =>
                            setSelectedBar({
                              fullDate: item.fullDate,
                              count: count,
                            })
                          }
                        >
                          <div
                            className="bar-value-top"
                            style={{ animationDelay: `${idx * 0.1}s` }}
                          >
                            {count > 0 ? count : ''}
                          </div>
                          <div
                            className={`bar ${count > 0 ? 'active-bar' : ''}`}
                            style={{ height: `${Math.max(8, h)}%` }}
                          ></div>
                          <div className="bar-label-group">
                            <span className="bar-day">{item.day}</span>
                            <span className="bar-date">{item.shortDate}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* PIECHART & FILTER JAM */}
                <div className="stat-card anim-hover anim-entry">
                  <div className="stat-title" style={{ flexWrap: 'nowrap' }}>
                    <span>📊 Performa {currentMonthName}</span>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: 'rgba(0,0,0,0.2)',
                        padding: '5px',
                        borderRadius: '10px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.75rem',
                          color: '#94a3b8',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Tepat (24H):
                      </span>
                      {/* Diubah menjadi type="text" agar fleksibel */}
                      <input
                        type="text"
                        placeholder="HH:MM"
                        className="filter-select"
                        style={{
                          padding: '6px',
                          width: '60px',
                          textAlign: 'center',
                        }}
                        value={lateThreshold}
                        onChange={(e) => setLateThreshold(e.target.value)}
                        title="Atur jam maksimal (Format 24 Jam, misal: 07:00)"
                      />
                    </div>
                  </div>
                  <div className="pie-chart-wrapper">
                    <div
                      className="pie-chart anim-click"
                      style={{
                        background: `conic-gradient(#10b981 0% ${pieStats.persenTepat}%, #ef4444 ${pieStats.persenTepat}% 100%)`,
                      }}
                    ></div>
                    <div className="legend">
                      <div className="legend-item">
                        <span className="dot green"></span>
                        <span>Tepat ({pieStats.tepat})</span>
                      </div>
                      <div className="legend-item">
                        <span className="dot red"></span>
                        <span>Telat ({pieStats.terlambat})</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* EARLY BIRDS */}
                <div className="stat-card anim-hover anim-entry">
                  <div className="stat-title">
                    <span style={{ color: '#ff6d00' }}>
                      🏆 Rajin {currentMonthName}
                    </span>
                    <select
                      className="filter-select"
                      value={earlyBirdClass}
                      onChange={(e) => setEarlyBirdClass(e.target.value)}
                    >
                      <option value="Semua">Semua Rombel</option>
                      {classList.map((c) => (
                        <option key={c} value={c}>
                          Rombel {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="early-bird-list">
                    {topEarlyBirds.length > 0 ? (
                      topEarlyBirds.map((siswa, idx) => (
                        <div key={idx} className="early-item anim-click">
                          <div className="medal-icon">
                            {idx === 0
                              ? '🥇'
                              : idx === 1
                              ? '🥈'
                              : idx === 2
                              ? '🥉'
                              : '⭐'}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div className="early-name">{siswa.nama}</div>
                            <span className="early-kelas">{siswa.kelas}</span>
                          </div>
                          <div className="early-time">{siswa.jam}</div>
                        </div>
                      ))
                    ) : (
                      <small
                        style={{
                          opacity: 0.6,
                          textAlign: 'center',
                          marginTop: '20px',
                        }}
                      >
                        Belum ada data absensi valid.
                      </small>
                    )}
                  </div>
                </div>
              </div>

              {/* ACTION MENU */}
              <div
                className="action-grid anim-entry"
                style={{ animationDelay: '0.5s' }}
              >
                <div
                  className="action-card anim-click anim-hover"
                  onClick={() => setView('login')}
                >
                  <div className="icon-box">📷</div>
                  <h3>Mode Scanner</h3>
                  <p
                    style={{
                      color: 'rgba(255,255,255,0.6)',
                      fontSize: '0.9rem',
                      margin: 0,
                    }}
                  >
                    Akses admin untuk scan QR siswa
                  </p>
                  <button className="action-btn anim-click">
                    Akses Sistem
                  </button>
                </div>
                <div
                  className="action-card anim-click anim-hover"
                  onClick={() => setView('parent')}
                >
                  <div className="icon-box">👨‍👩‍👧‍👦</div>
                  <h3>Portal Orang Tua</h3>
                  <p
                    style={{
                      color: 'rgba(255,255,255,0.6)',
                      fontSize: '0.9rem',
                      margin: 0,
                    }}
                  >
                    Cek riwayat absensi harian putra/i
                  </p>
                  <button className="action-btn anim-click">Cari Siswa</button>
                </div>
                <div
                  className="action-card anim-click anim-hover"
                  onClick={() => setView('class_report')}
                  style={{
                    background: 'linear-gradient(160deg, #1e293b, #19376d)',
                  }}
                >
                  <div className="icon-box">📈</div>
                  <h3>Laporan Per Kelas</h3>
                  <p
                    style={{
                      color: 'rgba(255,255,255,0.6)',
                      fontSize: '0.9rem',
                      margin: 0,
                    }}
                  >
                    Analisis grafik persentase mendalam
                  </p>
                  <button
                    className="action-btn anim-click"
                    style={{ color: '#19376d' }}
                  >
                    Buka Laporan
                  </button>
                </div>
              </div>
            </>
          )}

          {/* VIEW DAFTAR SISWA (Menggantikan Pop Up) */}
          {view === 'student_list' && (
            <div
              className="portal-container anim-entry"
              style={{
                maxWidth: '850px',
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '30px',
                  flexWrap: 'wrap',
                  gap: '15px',
                }}
              >
                <h2 style={{ color: '#ff6d00', margin: 0, fontSize: '1.6rem' }}>
                  🎓 Daftar Siswa Terdaftar
                </h2>
                <button
                  className="action-btn anim-click"
                  style={{
                    padding: '10px 25px',
                    background: 'rgba(255,255,255,0.1)',
                    color: 'white',
                    border: '1px solid rgba(255,255,255,0.2)',
                  }}
                  onClick={() => setView('dashboard')}
                >
                  ⬅ Kembali
                </button>
              </div>

              <div className="modal-filters" style={{ marginBottom: '25px' }}>
                <input
                  type="text"
                  placeholder="Cari Nama / NISN Siswa..."
                  value={searchSiswaModal}
                  onChange={(e) => setSearchSiswaModal(e.target.value)}
                />
                <select
                  value={filterKelasModal}
                  onChange={(e) => setFilterKelasModal(e.target.value)}
                >
                  <option value="Semua">Semua Rombel</option>
                  {classList.map((c) => (
                    <option key={c} value={c}>
                      Rombel {c}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="siswa-list-container"
                style={{ maxHeight: '55vh' }}
              >
                {filteredSiswaList.length > 0 ? (
                  filteredSiswaList.map((s) => (
                    <div key={s.id} className="siswa-row anim-hover">
                      <div className="siswa-info">
                        <h4>{s.nama}</h4>
                        <span>NISN: {s.nisn}</span>
                      </div>
                      <div className="siswa-badge">{s.kelas}</div>
                    </div>
                  ))
                ) : (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '40px',
                      color: '#94a3b8',
                      fontSize: '1.1rem',
                    }}
                  >
                    Tidak ada data siswa ditemukan.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW LAPORAN KELAS */}
          {view === 'class_report' && (
            <div
              className="portal-container anim-entry"
              style={{ maxWidth: '1000px', width: '100%' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '30px',
                  flexWrap: 'wrap',
                  gap: '20px',
                }}
              >
                <div>
                  <button
                    className="action-btn anim-click"
                    style={{
                      padding: '10px 25px',
                      background: 'rgba(255,255,255,0.1)',
                      color: 'white',
                      border: '1px solid rgba(255,255,255,0.2)',
                      marginBottom: '15px',
                    }}
                    onClick={() => setView('dashboard')}
                  >
                    ⬅ Kembali
                  </button>
                  <h2
                    style={{ color: '#ff6d00', margin: 0, fontSize: '1.6rem' }}
                  >
                    📈 Laporan Performa Kelas
                  </h2>
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: '15px',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'rgba(0,0,0,0.2)',
                      padding: '5px 15px',
                      borderRadius: '12px',
                    }}
                  >
                    <span style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
                      Filter Jam Tepat:
                    </span>
                    {/* Diubah menjadi type="text" agar fleksibel */}
                    <input
                      type="text"
                      placeholder="HH:MM"
                      className="filter-select"
                      style={{ width: '60px', textAlign: 'center' }}
                      value={reportLateThreshold}
                      onChange={(e) => setReportLateThreshold(e.target.value)}
                    />
                  </div>
                  <select
                    className="filter-select"
                    style={{ padding: '12px 20px', fontSize: '1rem' }}
                    value={reportClassSelected}
                    onChange={(e) => setReportClassSelected(e.target.value)}
                  >
                    <option value="Semua">Semua Rombel</option>
                    {classList.map((c) => (
                      <option key={c} value={c}>
                        Rombel {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="report-grid">
                {/* Line Chart */}
                <div className="report-card">
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '1.2rem' }}>
                    Tren Absensi (Minggu Ini)
                  </h3>
                  <div
                    style={{
                      display: 'flex',
                      gap: '15px',
                      fontSize: '0.85rem',
                      color: '#cbd5e1',
                      marginBottom: '10px',
                    }}
                  >
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <span className="dot green"></span> Hadir
                    </span>
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <span className="dot yellow"></span> Sakit
                    </span>
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <span className="dot blue"></span> Izin
                    </span>
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <span className="dot red"></span> Alpha
                    </span>
                  </div>
                  <div className="svg-chart-container">
                    {renderSVGLineChart()}
                  </div>
                </div>

                {/* Bar Chart Bulanan */}
                <div className="report-card">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '10px',
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: '1.2rem' }}>
                      Akumulasi per Bulan
                    </h3>
                    <select
                      className="filter-select"
                      style={{ fontSize: '0.9rem', padding: '8px 15px' }}
                      value={reportMonthSelected}
                      onChange={(e) => setReportMonthSelected(e.target.value)}
                    >
                      {listBulan.map((b) => (
                        <option key={b.val} value={b.val}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p
                    style={{ fontSize: '0.85rem', color: '#94a3b8', margin: 0 }}
                  >
                    Berdasarkan rombel dan bulan terpilih.
                  </p>
                  {renderSVGMontlyBar()}
                </div>

                {/* Pie Charts Semester */}
                <div className="report-card" style={{ gridColumn: '1 / -1' }}>
                  <h3
                    style={{
                      margin: '0 0 25px 0',
                      fontSize: '1.2rem',
                      textAlign: 'center',
                    }}
                  >
                    Persentase Tepat Waktu Berdasarkan Semester (Batas:{' '}
                    {reportLateThreshold})
                  </h3>
                  <div className="pie-grid">
                    <div
                      className="pie-box"
                      style={{ opacity: statGanjil.hasData ? 1 : 0.6 }}
                    >
                      <h4
                        style={{
                          margin: 0,
                          fontSize: '1.1rem',
                          color: statGanjil.hasData ? '#ff6d00' : '#94a3b8',
                        }}
                      >
                        Semester Ganjil
                      </h4>
                      <p
                        style={{
                          fontSize: '0.85rem',
                          color: '#94a3b8',
                          margin: '5px 0 15px 0',
                        }}
                      >
                        Juli - Desember
                      </p>
                      <div
                        className="pie-chart"
                        style={{
                          background: statGanjil.hasData
                            ? `conic-gradient(#10b981 0% ${statGanjil.pctTepat}%, #ef4444 ${statGanjil.pctTepat}% 100%)`
                            : 'conic-gradient(#334155 0% 100%)',
                        }}
                      ></div>
                      <span
                        style={{
                          fontSize: '0.95rem',
                          fontWeight: statGanjil.hasData ? 'bold' : 'normal',
                          marginTop: '10px',
                        }}
                      >
                        {statGanjil.hasData
                          ? `${statGanjil.pctTepat}% Tepat Waktu`
                          : 'Belum Ada Data'}
                      </span>
                    </div>

                    <div
                      className="pie-box"
                      style={{ opacity: statGenap.hasData ? 1 : 0.6 }}
                    >
                      <h4
                        style={{
                          margin: 0,
                          fontSize: '1.1rem',
                          color: statGenap.hasData ? '#ff6d00' : '#94a3b8',
                        }}
                      >
                        Semester Genap
                      </h4>
                      <p
                        style={{
                          fontSize: '0.85rem',
                          color: '#94a3b8',
                          margin: '5px 0 15px 0',
                        }}
                      >
                        Januari - Juni
                      </p>
                      <div
                        className="pie-chart"
                        style={{
                          background: statGenap.hasData
                            ? `conic-gradient(#10b981 0% ${statGenap.pctTepat}%, #ef4444 ${statGenap.pctTepat}% 100%)`
                            : 'conic-gradient(#334155 0% 100%)',
                        }}
                      ></div>
                      <span
                        style={{
                          fontSize: '0.95rem',
                          fontWeight: statGenap.hasData ? 'bold' : 'normal',
                          marginTop: '10px',
                        }}
                      >
                        {statGenap.hasData
                          ? `${statGenap.pctTepat}% Tepat Waktu`
                          : 'Belum Ada Data'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW LOGIN ADMIN */}
          {view === 'login' && (
            <div
              className="portal-container anim-entry"
              style={{ maxWidth: '450px' }}
            >
              <button
                className="action-btn anim-click"
                style={{
                  padding: '10px 25px',
                  marginBottom: '25px',
                  background: 'rgba(255,255,255,0.1)',
                  color: 'white',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
                onClick={() => setView('dashboard')}
              >
                ⬅ Kembali
              </button>
              <h2
                style={{
                  textAlign: 'center',
                  color: '#ff6d00',
                  marginBottom: '25px',
                  fontSize: '1.5rem',
                }}
              >
                Akses Mode Scanner
              </h2>
              <form onSubmit={handleAppAccess}>
                <input
                  type="password"
                  className="search-input"
                  placeholder="Masukkan Password..."
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  style={{
                    textAlign: 'center',
                    letterSpacing: '4px',
                    marginBottom: '25px',
                    width: '100%',
                    fontSize: '1.2rem',
                  }}
                />
                <button
                  type="submit"
                  className="search-btn anim-click"
                  style={{ width: '100%', padding: '18px', fontSize: '1.1rem' }}
                >
                  Masuk Aplikasi
                </button>
              </form>
            </div>
          )}

          {/* VIEW PORTAL ORANG TUA */}
          {view === 'parent' && (
            <div className="portal-container anim-entry">
              <button
                className="action-btn anim-click"
                style={{
                  padding: '10px 25px',
                  marginBottom: '30px',
                  background: 'rgba(255,255,255,0.1)',
                  color: 'white',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
                onClick={() => {
                  setView('dashboard');
                  setStudentData(null);
                  setSearchQuery('');
                }}
              >
                ⬅ Kembali
              </button>
              <h2
                style={{
                  color: '#ff6d00',
                  marginBottom: '30px',
                  fontSize: '1.6rem',
                }}
              >
                Pencarian Data Kehadiran Siswa
              </h2>
              <form onSubmit={handleParentSearch} className="search-form">
                <input
                  type="text"
                  className="search-input anim-click"
                  placeholder="Masukkan Nama atau NISN Siswa..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button type="submit" className="search-btn anim-click">
                  {loadingSearch ? 'Mencari...' : 'Cari Data'}
                </button>
              </form>

              {studentData && (
                <div style={{ animation: 'fadeInUp 0.5s' }}>
                  <div
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      borderRadius: '24px',
                      padding: '30px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '25px',
                      marginBottom: '30px',
                      border: '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <div
                      style={{
                        width: '80px',
                        height: '80px',
                        background: 'linear-gradient(135deg, #ff6d00, #ff9100)',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '2rem',
                        fontWeight: 'bold',
                        color: 'white',
                        boxShadow: '0 5px 15px rgba(255, 109, 0, 0.4)',
                        flexShrink: 0,
                      }}
                    >
                      {studentData.nama?.charAt(0)}
                    </div>
                    <div>
                      <h3
                        style={{
                          margin: '0 0 8px 0',
                          fontSize: '1.5rem',
                          color: 'white',
                        }}
                      >
                        {studentData.nama}
                      </h3>
                      <span
                        style={{
                          opacity: 0.8,
                          fontSize: '1.05rem',
                          color: '#cbd5e1',
                          display: 'block',
                        }}
                      >
                        NISN: {studentData.nisn}
                      </span>
                      <span
                        className="siswa-badge"
                        style={{
                          marginTop: '12px',
                          display: 'inline-block',
                          background: '#3b82f6',
                        }}
                      >
                        {studentData.kelas !== '-'
                          ? studentData.kelas
                          : 'Belum Ada Rombel'}
                      </span>
                    </div>
                  </div>

                  {/* GRAFIK TOTAL KEHADIRAN SISWA */}
                  {studentStats && (
                    <div
                      style={{
                        background: 'rgba(15, 23, 42, 0.6)',
                        padding: '25px',
                        borderRadius: '24px',
                        marginBottom: '40px',
                        border: '1px solid rgba(255,255,255,0.05)',
                      }}
                    >
                      <h4
                        style={{
                          margin: '0 0 20px 0',
                          color: '#cbd5e1',
                          fontSize: '1.1rem',
                          textAlign: 'center',
                        }}
                      >
                        📊 Total Akumulasi Kehadiran Keseluruhan
                      </h4>
                      <div
                        style={{
                          display: 'flex',
                          height: '140px',
                          alignItems: 'flex-end',
                          justifyContent: 'space-around',
                        }}
                      >
                        {[
                          {
                            label: 'Hadir',
                            val: studentStats.hadir,
                            color: '#10b981',
                          },
                          {
                            label: 'Sakit',
                            val: studentStats.sakit,
                            color: '#f59e0b',
                          },
                          {
                            label: 'Izin',
                            val: studentStats.izin,
                            color: '#3b82f6',
                          },
                          {
                            label: 'Alpha',
                            val: studentStats.alpha,
                            color: '#ef4444',
                          },
                        ].map((item, idx) => {
                          const maxVal = Math.max(
                            studentStats.hadir,
                            studentStats.sakit,
                            studentStats.izin,
                            studentStats.alpha,
                            5
                          );
                          const heightPct = (item.val / maxVal) * 100;
                          return (
                            <div
                              key={idx}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                width: '20%',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '1rem',
                                  color: 'white',
                                  marginBottom: '8px',
                                  fontWeight: 'bold',
                                }}
                              >
                                {item.val}
                              </span>
                              <div
                                style={{
                                  width: '100%',
                                  backgroundColor: item.color,
                                  height: `${Math.max(8, heightPct)}%`,
                                  borderRadius: '8px 8px 0 0',
                                  boxShadow: `0 0 15px ${item.color}50`,
                                  transition: 'height 0.8s ease',
                                }}
                              ></div>
                              <span
                                style={{
                                  fontSize: '0.9rem',
                                  color: '#94a3b8',
                                  marginTop: '12px',
                                  fontWeight: '600',
                                }}
                              >
                                {item.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <h4
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.1)',
                      paddingBottom: '15px',
                      color: '#ff6d00',
                      textTransform: 'uppercase',
                      fontSize: '1.1rem',
                    }}
                  >
                    🕒 Riwayat Kehadiran (20 Terakhir)
                  </h4>
                  {historyData.length > 0 ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '15px',
                      }}
                    >
                      {historyData.map((log, idx) => {
                        const isLate = cekKeterlambatan(log.jam, lateThreshold);
                        const statusColor =
                          (log.jenis_aktivitas || '').toLowerCase() === 'masuk'
                            ? isLate
                              ? '#ef4444'
                              : '#10b981'
                            : '#3b82f6';
                        return (
                          <div
                            key={idx}
                            className="anim-hover"
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '20px 25px',
                              background: 'rgba(255,255,255,0.03)',
                              borderRadius: '16px',
                              borderLeft: `6px solid ${statusColor}`,
                              borderRight: '1px solid rgba(255,255,255,0.05)',
                              borderTop: '1px solid rgba(255,255,255,0.05)',
                              borderBottom: '1px solid rgba(255,255,255,0.05)',
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontWeight: 'bold',
                                  fontSize: '1.1rem',
                                }}
                              >
                                {log.jenis_aktivitas}
                              </div>
                              <small
                                style={{ opacity: 0.7, fontSize: '0.9rem' }}
                              >
                                {formatFullDate(new Date(log.tanggal))}
                              </small>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div
                                style={{
                                  fontSize: '1.3rem',
                                  fontWeight: '900',
                                  fontFamily: 'monospace',
                                }}
                              >
                                {log.jam}
                              </div>
                              {(log.jenis_aktivitas || '').toLowerCase() ===
                                'masuk' && (
                                <small
                                  style={{
                                    color: statusColor,
                                    fontWeight: 'bold',
                                  }}
                                >
                                  {isLate ? 'Terlambat' : 'Tepat Waktu'}
                                </small>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '50px',
                        opacity: 0.6,
                        fontSize: '1.1rem',
                      }}
                    >
                      Belum ada riwayat kehadiran tercatat.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MODAL BAR DETAIL MINGGUAN */}
          {selectedBar && (
            <div className="modal-overlay" onClick={() => setSelectedBar(null)}>
              <div
                className="modal-siswa-box anim-entry"
                onClick={(e) => e.stopPropagation()}
                style={{
                  textAlign: 'center',
                  maxWidth: '400px',
                  alignItems: 'center',
                }}
              >
                <div
                  className="modal-siswa-header"
                  style={{
                    justifyContent: 'center',
                    position: 'relative',
                    width: '100%',
                  }}
                >
                  <h3
                    style={{ margin: 0, color: '#ff6d00', fontSize: '1.4rem' }}
                  >
                    Kehadiran Harian
                  </h3>
                  <button
                    className="btn-close"
                    onClick={() => setSelectedBar(null)}
                    style={{ position: 'absolute', right: 0, top: '-10px' }}
                  >
                    ×
                  </button>
                </div>
                <p
                  style={{ margin: '0', color: '#94a3b8', fontSize: '1.15rem' }}
                >
                  {selectedBar.fullDate}
                </p>
                <div
                  style={{
                    fontSize: '4.5rem',
                    fontWeight: '900',
                    color: 'white',
                    margin: '15px 0',
                    background: 'linear-gradient(180deg, #ffffff, #94a3b8)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  {selectedBar.count}{' '}
                  <span
                    style={{
                      fontSize: '1.4rem',
                      fontWeight: 'normal',
                      color: '#94a3b8',
                      WebkitTextFillColor: '#94a3b8',
                    }}
                  >
                    Siswa
                  </span>
                </div>
                <button
                  className="action-btn anim-click"
                  onClick={() => setSelectedBar(null)}
                  style={{ margin: '0 auto', width: '80%' }}
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {/* FOOTER */}
          {view !== 'app' && (
            <footer className="dash-footer">
              <div className="footer-line-1">Sistem Absensi Digital</div>
              <div className="footer-line-2">"Kalper Smart Attendance"</div>
              <div className="footer-line-3">SDN KALIJAGA PERMAI</div>
              <div className="footer-line-4">
                Developed by Akhmad Said © 2026
              </div>
            </footer>
          )}
        </div>
      )}
    </div>
  );
};

export default Dashboard;
