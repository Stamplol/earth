import { SCI_GEODATA } from '../data/scientificGeodata.js';

export function drawPremProfileChart(activeLayerId) {
  const box = document.getElementById('prem-profile-box');
  const canvas = document.getElementById('prem-chart-canvas');
  if (!box || !canvas || !SCI_GEODATA?.prem) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = canvas.clientWidth || 340;
  const ch = 122;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cw, ch);

  const padL = 26, padR = 34, padT = 10, padB = 20;
  const pw = cw - padL - padR;
  const ph = ch - padT - padB;
  const xOf = (depthKm) => padL + (depthKm / 6371.0) * pw;
  const yVel  = (vKmS) => padT + ph - (vKmS / 14.5) * ph;
  const yRho  = (rhoG) => padT + ph - (rhoG / 14.0) * ph;

  // Highlight band for active physical layer
  const bands = {
    crust: [0, 100, 'rgba(75,131,166,0.28)'],
    upper_mantle: [100, 670, 'rgba(217,72,30,0.22)'],
    lower_mantle: [670, 2891, 'rgba(240,124,25,0.20)'],
    outer_core: [2891, 5149.5, 'rgba(255,183,43,0.20)'],
    inner_core: [5149.5, 6371, 'rgba(255,240,179,0.22)']
  };
  if (bands[activeLayerId]) {
    const [d0, d1, col] = bands[activeLayerId];
    ctx.fillStyle = col;
    ctx.fillRect(xOf(d0), padT, Math.max(3, xOf(d1) - xOf(d0)), ph);
  }

  // Discontinuity guides (670, 2891, 5150 km)
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (const dk of [670, 2891, 5149.5]) {
    const gx = xOf(dk);
    ctx.beginPath();
    ctx.moveTo(gx, padT);
    ctx.lineTo(gx, padT + ph);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(padL, padT, pw, ph);

  const pts = SCI_GEODATA.prem;
  const plotCurve = (valIdx, yFn, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = xOf(pts[i][0]);
      const py = yFn(pts[i][valIdx]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  plotCurve(3, yRho, '#fbbf24'); // Density g/cm^3
  plotCurve(2, yVel, '#fb7185'); // Vs km/s (note exact 0 drop in Outer Core!)
  plotCurve(1, yVel, '#38bdf8'); // Vp km/s

  ctx.fillStyle = '#7d8ea6';
  ctx.font = '9.5px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('0', padL, ch - 5);
  ctx.textAlign = 'center';
  ctx.fillText('670', xOf(670), ch - 5);
  ctx.fillText('CMB 2,891', xOf(2891), ch - 5);
  const kmLabel = '6,371 km';
  const icbLabel = '5,150';
  const kmWidth = ctx.measureText(kmLabel).width;
  const icbHalf = ctx.measureText(icbLabel).width * 0.5;
  const icbX = Math.min(xOf(5149.5), cw - padR - kmWidth - icbHalf - 8);
  ctx.fillText(icbLabel, icbX, ch - 5);
  ctx.textAlign = 'right';
  ctx.fillText(kmLabel, cw - padR, ch - 5);

  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'right';
  ctx.fillText('14', padL - 3, padT + 8);
  ctx.fillText('km/s', padL - 2, padT + ph);

  ctx.fillStyle = '#fbbf24';
  ctx.textAlign = 'left';
  ctx.fillText('13.1', cw - padR + 3, padT + 8);
  ctx.fillText('g/cm³', cw - padR + 2, padT + ph);
  ctx.restore();
}
