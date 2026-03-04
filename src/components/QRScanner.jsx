import { useEffect } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';

const QRScanner = ({ onScanSuccess }) => {
  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      'reader',
      { fps: 10, qrbox: { width: 250, height: 250 } },
      false
    );
    scanner.render(
      (decodedText) => {
        scanner.clear();
        onScanSuccess(decodedText);
      },
      (err) => {}
    );
    return () => scanner.clear().catch((e) => console.error(e));
  }, []);

  return (
    <div style={{ marginTop: '20px' }}>
      <div id="reader" width="100%"></div>
      <p style={{ fontSize: '0.8rem', color: '#666' }}>
        Arahkan kamera ke QR Code
      </p>
    </div>
  );
};
export default QRScanner;
