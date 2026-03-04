import { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import * as XLSX from 'xlsx';
import { QRCodeCanvas } from 'qrcode.react';
// Pastikan path logo sesuai struktur folder Anda
import kalperLogo from '../assets/kalperapplogo.png';
import './AdminPanel.css';

const AdminPanel = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState('laporan');
  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState([]);

  // Custom Toast Notification State
  const [toast, setToast] = useState(null);

  // Array untuk merubah angka menjadi nama bulan
  const namaBulanArr = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];

  // --- FILTER & REPORT STATE ---
  const [config, setConfig] = useState({
    rombel: '',
    kategori: 'Absensi',
    periode: 'harian',
    tanggal: new Date().toISOString().slice(0, 10),
    bulan: new Date().getMonth() + 1,
    tahun: new Date().getFullYear(),
    semester: 'ganjil',
  });

  // --- PRINT CONFIGURATION STATE ---
  const [printConfig, setPrintConfig] = useState({
    kota: 'Cirebon',
    tanggal: new Date().toISOString().slice(0, 10),
    kepsekNama: 'Agus Wartono, S.Pd.SD., M.Pd.',
    kepsekNip: '197302172006041003',
    guruNama: 'Nama Wali Kelas, S.Pd.',
    guruNip: 'isi dengan NIP anda',
  });

  // --- DATA STATE ---
  const [rombelList, setRombelList] = useState([]);
  const [rombelMembers, setRombelMembers] = useState([]);
  const [rekapData, setRekapData] = useState([]);

  // --- MODAL KELOLA KELAS STATE ---
  const [classModal, setClassModal] = useState({
    isOpen: false,
    mode: 'create', // 'create' atau 'edit'
    rombelName: '',
    members: [], // Berisi array ID siswa
  });
  const [memberSearch, setMemberSearch] = useState('');

  // --- MODAL SISWA (CRUD) STATE ---
  const [editingSiswaId, setEditingSiswaId] = useState(null);
  const [editFormData, setEditFormData] = useState({ nisn: '', nama: '' });

  // --- HELPER: SHOW TOAST ---
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // 1. INITIAL LOAD
  useEffect(() => {
    fetchStudents();
    fetchRombelList();
  }, []);

  const fetchStudents = async () => {
    const { data, error } = await supabase
      .from('siswa')
      .select('*')
      .order('nama');
    if (error) showToast('Gagal memuat data siswa', 'error');
    else setStudents(data || []);
  };

  const fetchRombelList = async () => {
    const { data } = await supabase.rpc('get_list_rombel');
    if (data) setRombelList(data);
  };

  // 2. FETCH ANGGOTA KELAS SAAT DROPDOWN BERUBAH
  useEffect(() => {
    if (!config.rombel) {
      setRombelMembers([]);
      return;
    }
    const fetchMembers = async () => {
      const { data } = await supabase
        .from('rombel_siswa')
        .select('siswa_id')
        .eq('nama_rombel', config.rombel);
      if (data) setRombelMembers(data.map((m) => m.siswa_id));
    };
    fetchMembers();
  }, [config.rombel]);

  // 3. FETCH REKAP DATA
  const fetchReportData = async () => {
    if (!config.rombel)
      return showToast('Pilih Kelas Terlebih Dahulu!', 'warning');
    setLoading(true);

    let startDate, endDate;
    if (config.periode === 'harian') {
      startDate = endDate = config.tanggal;
    } else if (config.periode === 'bulanan') {
      startDate = `${config.tahun}-${String(config.bulan).padStart(2, '0')}-01`;
      endDate = `${config.tahun}-${String(config.bulan).padStart(
        2,
        '0'
      )}-${new Date(config.tahun, config.bulan, 0).getDate()}`;
    } else {
      if (config.semester === 'ganjil') {
        startDate = `${config.tahun}-07-01`;
        endDate = `${config.tahun}-12-31`;
      } else {
        startDate = `${config.tahun}-01-01`;
        endDate = `${config.tahun}-06-30`;
      }
    }

    const { data, error } = await supabase
      .from('view_rekap_absen')
      .select('*')
      .in('siswa_id', rombelMembers)
      .gte('tanggal', startDate)
      .lte('tanggal', endDate)
      .order('tanggal', { ascending: false });

    if (error) showToast(error.message, 'error');
    else {
      setRekapData(data || []);
      showToast('Data laporan berhasil dimuat', 'success');
    }
    setLoading(false);
  };

  // 4. MANAJEMEN MODAL KELAS & ANGGOTA
  const openCreateClassModal = () => {
    setMemberSearch('');
    setClassModal({
      isOpen: true,
      mode: 'create',
      rombelName: '',
      members: [],
    });
  };

  const openEditClassModal = () => {
    setMemberSearch('');
    setClassModal({
      isOpen: true,
      mode: 'edit',
      rombelName: config.rombel,
      members: [...rombelMembers], // Copy data anggota saat ini
    });
  };

  const toggleStudentInModal = (siswaId) => {
    const isSelected = classModal.members.includes(siswaId);
    if (isSelected) {
      setClassModal((prev) => ({
        ...prev,
        members: prev.members.filter((id) => id !== siswaId),
      }));
    } else {
      setClassModal((prev) => ({
        ...prev,
        members: [...prev.members, siswaId],
      }));
    }
  };

  const handleSaveClass = async () => {
    const { rombelName, members } = classModal;

    if (!rombelName || !rombelName.trim()) {
      return showToast('Nama kelas wajib diisi!', 'warning');
    }
    if (members.length === 0) {
      return showToast(
        'Pilih minimal 1 siswa agar kelas dapat disimpan!',
        'warning'
      );
    }

    setLoading(true);
    const finalRombelName = rombelName.trim().toUpperCase();

    try {
      // 1. Hapus data rombel lama agar bersih sebelum di-insert ulang
      await supabase
        .from('rombel_siswa')
        .delete()
        .eq('nama_rombel', finalRombelName);

      // 2. Insert data sesuai pilihan checkbox
      const inserts = members.map((id) => ({
        siswa_id: id,
        nama_rombel: finalRombelName,
      }));
      const { error } = await supabase.from('rombel_siswa').insert(inserts);

      if (error) throw error;

      showToast(`Kelas ${finalRombelName} berhasil disimpan!`, 'success');

      // 3. Refresh Dropdown & Pilih otomatis kelas tersebut
      await fetchRombelList();
      setConfig((prev) => ({ ...prev, rombel: finalRombelName }));
      setRombelMembers(members);

      // 4. Tutup Modal
      setClassModal({ ...classModal, isOpen: false });
    } catch (err) {
      showToast('Gagal menyimpan kelas: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // 5. MANAJEMEN SISWA (CRUD)
  const handleEditSave = async (id) => {
    if (!editFormData.nisn || !editFormData.nama)
      return showToast('NISN dan Nama wajib diisi!', 'warning');
    const { error } = await supabase
      .from('siswa')
      .update({ nisn: editFormData.nisn, nama: editFormData.nama })
      .eq('id', id);
    if (!error) {
      setEditingSiswaId(null);
      fetchStudents();
      showToast('Data siswa diperbarui', 'success');
    } else {
      showToast('Gagal menyimpan: ' + error.message, 'error');
    }
  };

  const handleDeleteAll = async () => {
    const konfirmasi = window.prompt(
      'PERINGATAN! Ini akan menghapus SEMUA data siswa secara permanen.\nKetik "HAPUS SEMUA" untuk melanjutkan:'
    );
    if (konfirmasi === 'HAPUS SEMUA') {
      setLoading(true);
      const { error } = await supabase
        .from('siswa')
        .delete()
        .not('id', 'is', null);
      setLoading(false);
      if (error) showToast(error.message, 'error');
      else {
        showToast('Seluruh data siswa berhasil dikosongkan.', 'success');
        fetchStudents();
      }
    }
  };

  // 6. HELPER FILTER & EXPORT
  const getFilteredData = () => {
    const target =
      config.kategori === 'Absensi'
        ? ['Masuk', 'Hadir', 'Sakit', 'Izin', 'Alpha']
        : config.kategori === 'Eskul'
        ? ['Eskul']
        : ['Perpus'];
    return rekapData.filter((r) => target.includes(r.jenis_aktivitas));
  };

  const handleExportExcel = () => {
    const tableElement = document.querySelector('.data-table');
    if (!tableElement)
      return showToast('Tabel data tidak ditemukan!', 'warning');

    try {
      const wb = XLSX.utils.table_to_book(tableElement, { sheet: 'Laporan' });
      XLSX.writeFile(
        wb,
        `Laporan_${config.kategori}_${config.rombel || 'Semua'}.xlsx`
      );
      showToast('File Excel berhasil diunduh', 'success');
    } catch (err) {
      showToast('Gagal memproses Export Excel: ' + err.message, 'error');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target.result, { type: 'binary' });
      const data = XLSX.utils
        .sheet_to_json(wb.Sheets[wb.SheetNames[0]])
        .map((r) => ({
          nisn: (r.nisn || r.NISN)?.toString().trim(),
          nama: (r.nama || r.NAMA)?.trim(),
        }))
        .filter((r) => r.nisn && r.nama);

      if (data.length === 0) {
        setLoading(false);
        return showToast('Format file salah atau kosong', 'error');
      }

      supabase
        .from('siswa')
        .upsert(data, { onConflict: 'nisn' })
        .then(({ error }) => {
          setLoading(false);
          if (!error) {
            showToast(`Import ${data.length} siswa sukses!`, 'success');
            fetchStudents();
            e.target.value = null; // reset input
          } else showToast(error.message, 'error');
        });
    };
    reader.readAsBinaryString(file);
  };

  const formatDateIndo = (dateStr) => {
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateStr).toLocaleDateString('id-ID', options);
  };

  // --- SUB-RENDER: Tables ---
  const renderEmptyState = (message, icon = '📭') => (
    <div className="empty-state no-print">
      <div className="empty-state-icon">{icon}</div>
      <h3>Belum Ada Data</h3>
      <p>{message}</p>
    </div>
  );

  const renderTableHarian = () => {
    const data = getFilteredData();
    if (data.length === 0)
      return renderEmptyState(
        'Tidak ada rekaman data pada periode ini. Pastikan siswa sudah melakukan tap kartu.',
        '🗓️'
      );

    return (
      <table className="data-table">
        <thead>
          <tr>
            <th>Jam Tap</th>
            <th>Nama Lengkap Siswa</th>
            <th>NISN</th>
            <th className="cell-center">Status</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr key={idx}>
              <td
                style={{ fontFamily: 'monospace', color: 'var(--secondary)' }}
              >
                {row.jam}
              </td>
              <td style={{ fontWeight: '500' }}>{row.nama}</td>
              <td style={{ color: 'var(--secondary)' }}>{row.nisn}</td>
              <td className="cell-center">
                <span
                  className={`badge badge-${row.jenis_aktivitas.toLowerCase()}`}
                >
                  {row.jenis_aktivitas}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const renderTableMatrix = () => {
    const siswaInClass = students.filter((s) => rombelMembers.includes(s.id));
    if (siswaInClass.length === 0)
      return renderEmptyState(
        'Kelas ini kosong. Silakan tambahkan anggota kelas terlebih dahulu melalui menu "Kelola Anggota".',
        '👥'
      );

    const daysInMonth = new Date(config.tahun, config.bulan, 0).getDate();
    const cols =
      config.periode === 'bulanan'
        ? Array.from({ length: daysInMonth }, (_, i) => i + 1)
        : ['Total'];

    return (
      <table className="data-table">
        <thead>
          <tr>
            <th style={{ zIndex: 20, left: 0, width: '50px' }}>No</th>
            <th style={{ zIndex: 20, left: 50, minWidth: '200px' }}>
              Nama Siswa
            </th>
            {config.periode === 'semester' && config.kategori === 'Absensi' ? (
              <>
                <th className="cell-center" title="Hadir">
                  H
                </th>
                <th className="cell-center" title="Sakit">
                  S
                </th>
                <th className="cell-center" title="Izin">
                  I
                </th>
                <th className="cell-center" title="Alpha">
                  A
                </th>
              </>
            ) : (
              cols.map((c) => (
                <th key={c} className="cell-center">
                  {c}
                </th>
              ))
            )}
          </tr>
        </thead>
        <tbody>
          {siswaInClass.map((s, idx) => {
            const myData = getFilteredData().filter((d) => d.siswa_id === s.id);
            return (
              <tr key={s.id}>
                <td
                  style={{
                    position: 'sticky',
                    left: 0,
                    background: 'inherit',
                    fontWeight: 'bold',
                    color: 'var(--secondary)',
                  }}
                >
                  {idx + 1}
                </td>
                <td
                  style={{
                    position: 'sticky',
                    left: 50,
                    background: 'inherit',
                    borderRight: '2px solid var(--border)',
                    fontWeight: '500',
                  }}
                >
                  {s.nama}
                </td>

                {config.periode === 'semester' ? (
                  config.kategori === 'Absensi' ? (
                    <>
                      <td className="cell-center">
                        <span className="badge badge-hadir">
                          {
                            myData.filter((r) =>
                              ['Hadir', 'Masuk'].includes(r.jenis_aktivitas)
                            ).length
                          }
                        </span>
                      </td>
                      <td className="cell-center">
                        <span className="badge badge-sakit">
                          {
                            myData.filter((r) => r.jenis_aktivitas === 'Sakit')
                              .length
                          }
                        </span>
                      </td>
                      <td className="cell-center">
                        <span className="badge badge-izin">
                          {
                            myData.filter((r) => r.jenis_aktivitas === 'Izin')
                              .length
                          }
                        </span>
                      </td>
                      <td className="cell-center">
                        <span className="badge badge-alpha">
                          {
                            myData.filter((r) => r.jenis_aktivitas === 'Alpha')
                              .length
                          }
                        </span>
                      </td>
                    </>
                  ) : (
                    <td className="cell-center">
                      <strong>{myData.length}</strong>
                    </td>
                  )
                ) : (
                  cols.map((day) => {
                    const dateStr = `${config.tahun}-${String(
                      config.bulan
                    ).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const found = myData.find((d) => d.tanggal === dateStr);
                    let content = <span style={{ color: '#cbd5e1' }}>-</span>;
                    if (found) {
                      if (config.kategori === 'Absensi') {
                        const st = found.jenis_aktivitas;
                        content = (
                          <span
                            className={`badge badge-${st.toLowerCase()}`}
                            style={{ padding: '0.2rem 0.5rem' }}
                          >
                            {st === 'Masuk' || st === 'Hadir'
                              ? '✓'
                              : st.charAt(0)}
                          </span>
                        );
                      } else {
                        content = (
                          <span
                            className="badge badge-hadir"
                            style={{ padding: '0.2rem 0.5rem' }}
                          >
                            ✓
                          </span>
                        );
                      }
                    }
                    return (
                      <td key={day} className="cell-center">
                        {content}
                      </td>
                    );
                  })
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  // --- VIEWS ---
  const renderSiswaManager = () => {
    // Memakai local state 'memberSearch' yang kebetulan sama fungsinya di modal, aman digunakan juga disini
    const filtered = students.filter((s) =>
      s.nama.toLowerCase().includes(memberSearch.toLowerCase())
    );

    return (
      <div style={{ padding: '1.5rem 2rem' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '1.5rem',
            marginBottom: '1.5rem',
          }}
        >
          <div className="control-card" style={{ margin: 0 }}>
            <span className="control-title">📥 Import Excel Massal</span>
            <input
              type="file"
              accept=".xlsx"
              onChange={handleFileUpload}
              className="input-field"
              disabled={loading}
            />
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                marginTop: '0.75rem',
              }}
            >
              Format Kolom Wajib: <b>NISN</b> & <b>NAMA</b>
            </p>
          </div>
          <div className="control-card" style={{ margin: 0 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <span
                className="control-title"
                style={{ margin: 0, border: 'none', padding: 0 }}
              >
                🔍 Cari & Filter
              </span>
              <button
                className="btn btn-danger btn-sm"
                onClick={handleDeleteAll}
              >
                ⚠️ Kosongkan
              </button>
            </div>
            <input
              type="text"
              placeholder="Ketik nama siswa..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <div
          className="table-responsive"
          style={{
            maxHeight: '600px',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '20%' }}>NISN</th>
                <th>Nama Siswa Lengkap</th>
                <th className="cell-center" style={{ width: '20%' }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  {editingSiswaId === s.id ? (
                    <>
                      <td>
                        <input
                          type="text"
                          className="input-field"
                          value={editFormData.nisn}
                          onChange={(e) =>
                            setEditFormData({
                              ...editFormData,
                              nisn: e.target.value,
                            })
                          }
                          style={{ padding: '0.5rem' }}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input-field"
                          value={editFormData.nama}
                          onChange={(e) =>
                            setEditFormData({
                              ...editFormData,
                              nama: e.target.value,
                            })
                          }
                          style={{ padding: '0.5rem' }}
                        />
                      </td>
                      <td className="cell-center action-buttons">
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => handleEditSave(s.id)}
                        >
                          💾
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingSiswaId(null)}
                        >
                          ❌
                        </button>
                      </td>
                    </>
                  ) : (
                    <>
                      <td
                        style={{
                          fontFamily: 'monospace',
                          color: 'var(--primary)',
                          fontWeight: 'bold',
                        }}
                      >
                        {s.nisn}
                      </td>
                      <td style={{ fontWeight: '500' }}>{s.nama}</td>
                      <td className="cell-center action-buttons">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingSiswaId(s.id);
                            setEditFormData({ nisn: s.nisn, nama: s.nama });
                          }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={async () => {
                            if (
                              window.confirm(`Yakin ingin menghapus ${s.nama}?`)
                            ) {
                              await supabase
                                .from('siswa')
                                .delete()
                                .eq('id', s.id);
                              showToast('Siswa berhasil dihapus', 'success');
                              fetchStudents();
                            }
                          }}
                        >
                          🗑️
                        </button>
                      </td>
                    </>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan="3"
                    style={{
                      textAlign: 'center',
                      padding: '3rem',
                      color: 'var(--secondary)',
                    }}
                  >
                    Belum ada data siswa ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderPrintView = () => {
    // Siswa yang difilter khusus untuk cetak kartu
    const targetStudents = config.rombel
      ? students.filter((s) => rombelMembers.includes(s.id))
      : students;

    return (
      <div className="print-layout-container">
        <div
          className="no-print content-header"
          style={{
            marginBottom: '2rem',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div>
            <h2>Pratinjau Kartu Pelajar</h2>
            <span>
              Menyiapkan <b>{targetStudents.length}</b> kartu untuk dicetak.
            </span>
          </div>

          <div className="action-buttons">
            <select
              className="select-field"
              style={{ width: '200px' }}
              value={config.rombel}
              onChange={(e) => setConfig({ ...config, rombel: e.target.value })}
            >
              <option value="">-- Semua Kelas --</option>
              {rombelList.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button className="btn btn-primary" onClick={() => window.print()}>
              🖨️ Cetak A4 Sekarang
            </button>
          </div>
        </div>

        {targetStudents.length === 0 ? (
          renderEmptyState(
            'Tidak ada kartu untuk ditampilkan. Pilih kelas atau tambahkan siswa.',
            '🪪'
          )
        ) : (
          <div className="card-grid">
            {targetStudents.map((s) => (
              <div key={s.id} className="id-card">
                <div className="id-header">
                  <img
                    src={kalperLogo}
                    alt="Logo"
                    style={{
                      width: '26px',
                      height: '26px',
                      objectFit: 'contain',
                      marginBottom: '2px',
                    }}
                  />
                  <div
                    style={{
                      fontWeight: '900',
                      fontSize: '11.5pt',
                      letterSpacing: '1px',
                      textShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    }}
                  >
                    KALPER CARD
                  </div>
                  <div
                    style={{
                      fontSize: '5.5pt',
                      color: '#fbbf24',
                      fontWeight: '700',
                      marginTop: '1px',
                      letterSpacing: '0.5px',
                    }}
                  >
                    SDN KALIJAGA PERMAI
                  </div>
                </div>
                <div className="id-body">
                  <div style={{ textAlign: 'center', width: '100%' }}>
                    <div className="id-name">{s.nama}</div>
                    <div className="id-nisn">{s.nisn}</div>
                  </div>
                  <div className="id-qr">
                    <QRCodeCanvas
                      value={s.nisn || 'nodata'}
                      size={110}
                      level="H"
                    />
                  </div>
                </div>
                <div className="id-footer"></div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderContent = () => {
    if (activeTab === 'cetak') return renderPrintView();
    if (activeTab === 'siswa') return renderSiswaManager();

    let periodeTeks =
      config.periode === 'harian'
        ? formatDateIndo(config.tanggal)
        : config.periode === 'bulanan'
        ? `Bulan ${namaBulanArr[config.bulan - 1]} Tahun ${config.tahun}`
        : `Semester ${config.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ${
            config.tahun
          }`;

    return (
      <>
        {/* HEADER KHUSUS CETAK DENGAN LOGO */}
        <div className="print-only laporan-header-print">
          <img
            src={kalperLogo}
            alt="Logo Sekolah"
            className="header-logo-print"
          />
          <div className="header-text-print">
            <h2>Laporan Data {config.kategori} Siswa</h2>
            <p>SDN Kalijaga Permai</p>
            <p style={{ marginTop: '8px' }}>
              <strong>Kelas:</strong> {config.rombel || 'Semua'} &nbsp;|&nbsp;{' '}
              <strong>Periode:</strong> {periodeTeks}
            </p>
          </div>
        </div>

        {/* HEADER TAMPILAN LAYAR */}
        <div className="content-header no-print">
          <div>
            <h2>📊 Laporan {config.kategori}</h2>
            <span>
              Kelas:{' '}
              <strong style={{ color: 'var(--primary)' }}>
                {config.rombel || 'Semua'}
              </strong>{' '}
              &bull; Periode:{' '}
              <span style={{ textTransform: 'capitalize' }}>
                {config.periode}
              </span>
            </span>
          </div>
          <div className="action-buttons">
            <button
              className="btn btn-secondary"
              onClick={() => window.print()}
            >
              🖨️ Print PDF
            </button>
            <button className="btn btn-success" onClick={handleExportExcel}>
              📥 Export Excel
            </button>
          </div>
        </div>

        {/* TABEL DATA */}
        <div className="table-responsive">
          {config.periode === 'harian'
            ? renderTableHarian()
            : renderTableMatrix()}
        </div>

        {/* TANDA TANGAN KHUSUS CETAK */}
        <div className="print-only signature-area">
          <div className="signature-box">
            <p>Mengetahui,</p>
            <p>Kepala Sekolah</p>
            <p className="signature-name">{printConfig.kepsekNama}</p>
            <p>NIP. {printConfig.kepsekNip}</p>
          </div>
          <div className="signature-box">
            <p>
              {printConfig.kota}, {formatDateIndo(printConfig.tanggal)}
            </p>
            <p>Wali Kelas {config.rombel}</p>
            <p className="signature-name">{printConfig.guruNama}</p>
            <p>NIP. {printConfig.guruNip}</p>
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="admin-layout">
      {/* GLOBAL TOAST */}
      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>
            {toast.type === 'success'
              ? '✅'
              : toast.type === 'error'
              ? '❌'
              : '⚠️'}
            {toast.message}
          </div>
        </div>
      )}

      {/* HEADER UTAMA */}
      <header className="admin-header no-print">
        <div className="brand">
          <h1>⚙️ Kalper App Admin</h1>
        </div>
        <nav className="nav-tabs">
          <button
            className={`nav-btn ${activeTab === 'laporan' ? 'active' : ''}`}
            onClick={() => setActiveTab('laporan')}
          >
            📊 Laporan
          </button>
          <button
            className={`nav-btn ${activeTab === 'siswa' ? 'active' : ''}`}
            onClick={() => setActiveTab('siswa')}
          >
            👥 Data Siswa
          </button>
          <button
            className={`nav-btn ${activeTab === 'cetak' ? 'active' : ''}`}
            onClick={() => setActiveTab('cetak')}
          >
            🪪 Cetak Kartu
          </button>
          <button className="nav-btn btn-logout" onClick={onBack}>
            Keluar 🚪
          </button>
        </nav>
      </header>

      {/* DASHBOARD CONTENT GRID */}
      <div className="dashboard-grid">
        {/* SIDEBAR */}
        {activeTab !== 'siswa' && activeTab !== 'cetak' && (
          <aside className="sidebar-controls no-print">
            {/* BOX 1: PILIH KELAS (FILTER LAPORAN) */}
            <div className="control-card">
              <span className="control-title">📂 1. Pilih Kelas Laporan</span>
              <div className="form-group">
                <select
                  className="select-field"
                  value={config.rombel}
                  onChange={(e) =>
                    setConfig({ ...config, rombel: e.target.value })
                  }
                >
                  <option value="">-- Semua Kelas / Pilih --</option>
                  {rombelList.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              {config.rombel && (
                <button
                  className="btn btn-secondary btn-full"
                  style={{ marginTop: '0.5rem' }}
                  onClick={openEditClassModal}
                >
                  👥 Edit Anggota Kelas Ini
                </button>
              )}
            </div>

            {/* BOX 1B: TAMBAH KELAS BARU */}
            <div className="control-card">
              <span className="control-title">✨ Kelas Baru</span>
              <p
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  marginBottom: '1rem',
                }}
              >
                Buat kelas dan pilih daftar siswanya.
              </p>
              <button
                className="btn btn-primary btn-full"
                onClick={openCreateClassModal}
              >
                ➕ Buat Kelas & Anggota
              </button>
            </div>

            {/* BOX 2: PARAMETER LAPORAN */}
            <div className="control-card">
              <span className="control-title">⚙️ 2. Parameter Laporan</span>
              <div className="form-group">
                <label>Kategori</label>
                <select
                  className="select-field"
                  value={config.kategori}
                  onChange={(e) =>
                    setConfig({ ...config, kategori: e.target.value })
                  }
                >
                  <option value="Absensi">🏫 Kehadiran Kelas</option>
                  <option value="Eskul">⚽ Ekstrakurikuler</option>
                  <option value="Perpus">📚 Kunjungan Perpus</option>
                </select>
              </div>
              <div className="form-group">
                <label>Waktu Laporan</label>
                <select
                  className="select-field"
                  value={config.periode}
                  onChange={(e) =>
                    setConfig({ ...config, periode: e.target.value })
                  }
                >
                  <option value="harian">📅 Harian</option>
                  <option value="bulanan">🗓️ Bulanan (Matrix)</option>
                  <option value="semester">🎓 Semester (Rekap)</option>
                </select>
              </div>

              <div className="form-group">
                {config.periode === 'harian' && (
                  <input
                    type="date"
                    className="input-field"
                    value={config.tanggal}
                    onChange={(e) =>
                      setConfig({ ...config, tanggal: e.target.value })
                    }
                  />
                )}

                {(config.periode === 'bulanan' ||
                  config.periode === 'semester') && (
                  <div
                    className="form-row"
                    style={{ flexDirection: 'column', gap: '0.75rem' }}
                  >
                    {config.periode === 'bulanan' && (
                      <select
                        className="select-field"
                        value={config.bulan}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            bulan: parseInt(e.target.value),
                          })
                        }
                      >
                        {namaBulanArr.map((bln, i) => (
                          <option key={i} value={i + 1}>
                            {bln}
                          </option>
                        ))}
                      </select>
                    )}

                    {config.periode === 'semester' && (
                      <select
                        className="select-field"
                        value={config.semester}
                        onChange={(e) =>
                          setConfig({ ...config, semester: e.target.value })
                        }
                      >
                        <option value="ganjil">Semester Ganjil</option>
                        <option value="genap">Semester Genap</option>
                      </select>
                    )}

                    <input
                      type="number"
                      className="input-field"
                      placeholder="Tahun"
                      value={config.tahun}
                      onChange={(e) =>
                        setConfig({ ...config, tahun: e.target.value })
                      }
                    />
                  </div>
                )}
              </div>

              <button
                className="btn btn-orange btn-full"
                style={{ marginTop: '0.75rem', padding: '0.85rem' }}
                onClick={fetchReportData}
                disabled={loading}
              >
                {loading ? '⏳ Memproses Data...' : '🔍 Tampilkan Data Laporan'}
              </button>
            </div>

            {/* BOX 3: INFO TANDA TANGAN CETAK */}
            <div className="control-card">
              <span className="control-title">
                🖨️ 3. Info Tanda Tangan Cetak
              </span>
              <div className="form-row form-group">
                <input
                  type="text"
                  className="input-field"
                  placeholder="Kota"
                  value={printConfig.kota}
                  onChange={(e) =>
                    setPrintConfig({ ...printConfig, kota: e.target.value })
                  }
                />
                <input
                  type="date"
                  className="input-field"
                  value={printConfig.tanggal}
                  onChange={(e) =>
                    setPrintConfig({ ...printConfig, tanggal: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Kepala Sekolah</label>
                <input
                  type="text"
                  className="input-field"
                  style={{ marginBottom: '8px' }}
                  placeholder="Nama Kepala Sekolah"
                  value={printConfig.kepsekNama}
                  onChange={(e) =>
                    setPrintConfig({
                      ...printConfig,
                      kepsekNama: e.target.value,
                    })
                  }
                />
                <input
                  type="text"
                  className="input-field"
                  placeholder="NIP Kepala Sekolah"
                  value={printConfig.kepsekNip}
                  onChange={(e) =>
                    setPrintConfig({
                      ...printConfig,
                      kepsekNip: e.target.value,
                    })
                  }
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Wali Kelas</label>
                <input
                  type="text"
                  className="input-field"
                  style={{ marginBottom: '8px' }}
                  placeholder="Nama Wali Kelas"
                  value={printConfig.guruNama}
                  onChange={(e) =>
                    setPrintConfig({ ...printConfig, guruNama: e.target.value })
                  }
                />
                <input
                  type="text"
                  className="input-field"
                  placeholder="NIP Wali Kelas"
                  value={printConfig.guruNip}
                  onChange={(e) =>
                    setPrintConfig({ ...printConfig, guruNip: e.target.value })
                  }
                />
              </div>
            </div>
          </aside>
        )}

        {/* MAIN CONTENT AREA */}
        <main
          className="main-content"
          style={
            activeTab === 'siswa' || activeTab === 'cetak'
              ? { gridColumn: '1 / -1' }
              : {}
          }
        >
          {renderContent()}
        </main>
      </div>

      {/* MODAL KELOLA KELAS & ANGGOTA */}
      {classModal.isOpen && (
        <div
          className="modal-overlay"
          onClick={() => setClassModal({ ...classModal, isOpen: false })}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>
              {classModal.mode === 'create'
                ? '✨ Buat Kelas Baru'
                : `✏️ Edit Anggota: ${classModal.rombelName}`}
            </h3>

            {/* Hanya tampilkan input jika mode Buat Kelas Baru */}
            {classModal.mode === 'create' && (
              <div className="form-group">
                <label>Nama Kelas</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Contoh: KELAS 1A"
                  value={classModal.rombelName}
                  onChange={(e) =>
                    setClassModal({
                      ...classModal,
                      rombelName: e.target.value.toUpperCase(),
                    })
                  }
                  autoFocus
                />
              </div>
            )}

            <div className="form-group" style={{ marginBottom: '0.5rem' }}>
              <label>Pilih Siswa ({classModal.members.length} Terpilih)</label>
              <input
                type="text"
                placeholder="Cari nama siswa..."
                className="input-field"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
              />
            </div>

            {/* List Pilihan Siswa */}
            <div className="student-list" style={{ minHeight: '300px' }}>
              {students
                .filter((s) =>
                  s.nama.toLowerCase().includes(memberSearch.toLowerCase())
                )
                .map((s) => {
                  const isSelected = classModal.members.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      className={`student-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => toggleStudentInModal(s.id)}
                    >
                      <div>
                        <strong
                          style={{
                            display: 'block',
                            color: 'var(--text-main)',
                            marginBottom: '4px',
                          }}
                        >
                          {s.nama}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.8rem',
                            color: 'var(--secondary)',
                            fontFamily: 'monospace',
                          }}
                        >
                          {s.nisn}
                        </span>
                      </div>
                      {isSelected ? (
                        <span style={{ fontSize: '1.25rem' }}>✅</span>
                      ) : (
                        <span style={{ opacity: 0.15, fontSize: '1.25rem' }}>
                          ➕
                        </span>
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Tombol Footer Modal */}
            <div className="form-row" style={{ marginTop: '1.5rem' }}>
              <button
                className="btn btn-secondary btn-full"
                disabled={loading}
                onClick={() => setClassModal({ ...classModal, isOpen: false })}
              >
                ❌ Batal
              </button>
              <button
                className="btn btn-success btn-full"
                disabled={loading}
                onClick={handleSaveClass}
              >
                {loading ? '⏳ Menyimpan...' : '💾 Simpan Kelas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
