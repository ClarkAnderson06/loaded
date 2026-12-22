import { validBarcode } from './logic.js';

let lib;
function loadLib() {
  return (lib ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/zxing-reader.js';
    s.onload = () => {
      const wasm = new URL('vendor/zxing_reader.wasm', document.baseURI).href;
      window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => wasm } });
      ok(window.ZXingWASM);
    };
    s.onerror = () => { lib = null; no(new Error('scanner failed to load')); };
    document.head.append(s);
  }));
}

export async function decode(imageData) {
  const z = await loadLib();
  const found = await z.readBarcodes(imageData, { formats: ['EAN13', 'UPCA', 'EAN8', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
  const code = found.find((r) => r.isValid)?.text;
  return code && validBarcode(code) ? code : null;
}

/** Starts the camera. Returns a stop function. */
export async function startScan(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NoCamera' });
  let live = true, stream;
  const stop = () => { live = false; stream?.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
  video.srcObject = stream;
  await video.play();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  (async () => {
    while (live) {
      if (video.videoWidth) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        const code = await decode(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => null);
        if (code && live) { stop(); onCode(code); return; }
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  })();
  return stop;
}
